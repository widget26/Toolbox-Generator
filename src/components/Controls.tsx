import type { BaseplateParams } from '../lib/params';
import { DEFAULT_PARAMS } from '../lib/params';
import { BED_PRESETS, DRAWER_PRESETS } from '../lib/presets';

type Key = keyof BaseplateParams;

interface FieldProps {
  label: string;
  k: Key;
  params: BaseplateParams;
  onChange: (p: Partial<BaseplateParams>) => void;
  step?: number;
  min?: number;
  hint?: string;
}

function NumberField({ label, k, params, onChange, step = 0.5, min = 0, hint }: FieldProps) {
  return (
    <label className="field" title={hint}>
      <span className="field-label">{label}</span>
      <span className="field-input">
        <input
          type="number"
          value={params[k]}
          step={step}
          min={min}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (Number.isFinite(v)) onChange({ [k]: v } as Partial<BaseplateParams>);
          }}
        />
        <span className="unit">mm</span>
      </span>
    </label>
  );
}

interface Props {
  params: BaseplateParams;
  onChange: (p: Partial<BaseplateParams>) => void;
}

export function Controls({ params, onChange }: Props) {
  const f = { params, onChange };
  const bedMatch = BED_PRESETS.find((b) => b.width === params.bedWidth && b.depth === params.bedDepth);
  const drawerMatch = DRAWER_PRESETS.find((d) => d.width === params.drawerWidth && d.depth === params.drawerDepth);

  return (
    <div className="controls">
      <section>
        <h3>Drawer</h3>
        <select
          value={drawerMatch?.name ?? ''}
          onChange={(e) => {
            const d = DRAWER_PRESETS.find((x) => x.name === e.target.value);
            if (d) onChange({ drawerWidth: d.width, drawerDepth: d.depth });
          }}
        >
          <option value="">Custom size</option>
          {DRAWER_PRESETS.map((d) => (
            <option key={d.name} value={d.name}>
              {d.name}
            </option>
          ))}
        </select>
        <div className="row2">
          <NumberField label="Inside width" k="drawerWidth" {...f} hint="Left to right, wall to wall" />
          <NumberField label="Inside depth" k="drawerDepth" {...f} hint="Front to back, wall to wall" />
        </div>
        <NumberField label="Gap to each wall" k="wallClearance" step={0.25} {...f} hint="Clearance between the outer plates and the drawer walls" />
      </section>

      <section>
        <h3>Printer bed</h3>
        <select
          value={bedMatch?.name ?? ''}
          onChange={(e) => {
            const b = BED_PRESETS.find((x) => x.name === e.target.value);
            if (b) onChange({ bedWidth: b.width, bedDepth: b.depth });
          }}
        >
          <option value="">Custom size</option>
          {BED_PRESETS.map((b) => (
            <option key={b.name} value={b.name}>
              {b.name} ({b.width} × {b.depth})
            </option>
          ))}
        </select>
        <div className="row2">
          <NumberField label="Bed width" k="bedWidth" step={1} {...f} />
          <NumberField label="Bed depth" k="bedDepth" step={1} {...f} />
        </div>
        <NumberField label="Margin around tile" k="bedMargin" step={1} {...f} hint="Room for brim, skirt and the purge area" />
      </section>

      <section>
        <h3>Grid</h3>
        <div className="row2">
          <NumberField label="Hole pitch" k="pitch" step={0.1} min={4} {...f} hint="Toolgrid standard is 9.5 mm" />
          <NumberField label="Hole Ø" k="holeDiameter" step={0.05} min={1} {...f} hint="Toolgrid standard is 4.0 mm. Add 0.1–0.2 if pins are tight." />
        </div>
        <NumberField label="Hole lead-in chamfer" k="holeChamfer" step={0.1} {...f} />
      </section>

      <section>
        <h3>Plate</h3>
        <NumberField label="Thickness" k="thickness" step={0.5} min={2} {...f} hint="Official boards are 9.5 mm. Thinner plates print faster, but check your screws won't poke out the bottom." />
        {params.thickness < 8 && <p className="warn">Thinner than 8 mm: check that your holder screws won't poke through the bottom.</p>}
      </section>

      <button className="link" onClick={() => onChange(DEFAULT_PARAMS)}>
        Reset to defaults
      </button>
    </div>
  );
}
