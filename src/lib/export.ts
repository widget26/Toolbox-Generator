import { strToU8, zipSync } from 'fflate';

export interface ExportPart {
  name: string;
  positions: Float32Array;
  indices: Uint32Array;
  /** Offset applied when placing parts side by side in a 3MF. */
  offset?: [number, number, number];
}

const num = (v: number) => {
  const s = v.toFixed(3);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
};

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface SlicerSettings {
  /** Bambu Studio / OrcaSlicer keys. */
  bambu: Record<string, string>;
  /** PrusaSlicer keys. */
  prusa: Record<string, string>;
}

/**
 * A 3MF that Bambu Studio, OrcaSlicer and PrusaSlicer all open. With
 * `settings`, each object also carries per-object print settings
 * (Metadata/model_settings.config for Bambu/Orca, Slic3r_PE_model.config for
 * PrusaSlicer). They override whatever process profile is selected, and still
 * show up as editable object settings in the slicer.
 */
export function build3mf(parts: ExportPart[], settings?: SlicerSettings): Uint8Array {
  const objects: string[] = [];
  const items: string[] = [];
  parts.forEach((part, i) => {
    const id = i + 1;
    const [ox, oy, oz] = part.offset ?? [0, 0, 0];
    const v: string[] = [];
    for (let k = 0; k < part.positions.length; k += 3) {
      v.push(`<vertex x="${num(part.positions[k] + ox)}" y="${num(part.positions[k + 1] + oy)}" z="${num(part.positions[k + 2] + oz)}"/>`);
    }
    const t: string[] = [];
    for (let k = 0; k < part.indices.length; k += 3) {
      t.push(`<triangle v1="${part.indices[k]}" v2="${part.indices[k + 1]}" v3="${part.indices[k + 2]}"/>`);
    }
    objects.push(
      `<object id="${id}" name="${escapeXml(part.name)}" type="model"><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>`,
    );
    items.push(`<item objectid="${id}"/>`);
  });

  const model =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">` +
    `<metadata name="Application">Toolgrid Generator</metadata>` +
    `<resources>${objects.join('')}</resources><build>${items.join('')}</build></model>`;

  const contentTypes =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>` +
    `</Types>`;

  const rels =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>` +
    `</Relationships>`;

  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    '3D/3dmodel.model': strToU8(model),
  };

  if (settings) {
    const meta = (key: string, value: string, type?: string) =>
      `<metadata${type ? ` type="${type}"` : ''} key="${escapeXml(key)}" value="${escapeXml(value)}"/>`;
    const bambu = parts.map((part, i) =>
      [`<object id="${i + 1}">`, meta('name', part.name), ...Object.entries(settings.bambu).map(([k, v]) => meta(k, v)), `</object>`].join(''),
    );
    files['Metadata/model_settings.config'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<config>${bambu.join('')}</config>`);
    const prusa = parts.map((part, i) =>
      [
        `<object id="${i + 1}" instances_count="1">`,
        meta('name', part.name, 'object'),
        ...Object.entries(settings.prusa).map(([k, v]) => meta(k, v, 'object')),
        `<volume firstid="0" lastid="${part.indices.length / 3 - 1}">${meta('name', part.name, 'volume')}</volume>`,
        `</object>`,
      ].join(''),
    );
    files['Metadata/Slic3r_PE_model.config'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<config>${prusa.join('')}</config>`);
  }

  return zipSync(files, { level: 6 });
}

/** Binary STL for a single part. */
export function buildStl(part: ExportPart): Uint8Array {
  const triCount = part.indices.length / 3;
  const buf = new ArrayBuffer(84 + triCount * 50);
  const view = new DataView(buf);
  const header = `Toolgrid Generator - ${part.name}`.slice(0, 79);
  for (let i = 0; i < header.length; i++) view.setUint8(i, header.charCodeAt(i));
  view.setUint32(80, triCount, true);
  const p = part.positions;
  let o = 84;
  for (let t = 0; t < triCount; t++) {
    const a = part.indices[t * 3] * 3;
    const b = part.indices[t * 3 + 1] * 3;
    const c = part.indices[t * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    view.setFloat32(o, nx, true); view.setFloat32(o + 4, ny, true); view.setFloat32(o + 8, nz, true);
    o += 12;
    for (const idx of [a, b, c]) {
      view.setFloat32(o, p[idx], true); view.setFloat32(o + 4, p[idx + 1], true); view.setFloat32(o + 8, p[idx + 2], true);
      o += 12;
    }
    view.setUint16(o, 0, true);
    o += 2;
  }
  return new Uint8Array(buf);
}

export function downloadBytes(bytes: Uint8Array, filename: string, mime = 'application/octet-stream') {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
