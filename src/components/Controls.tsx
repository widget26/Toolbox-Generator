import { useState } from 'react';
import { layoutGrams } from '../lib/estimate';
import { computeLayout } from '../lib/layout';
import {
  SHELL_PRESETS,
  shellPreset,
  DEFAULT_PARAMS,
  TOOLGRID_HOLE,
  TOOLGRID_PITCH,
  type BaseplateParams,
  type ConnectorType,
} from '../lib/params';
import { BED_PRESETS, DRAWER_PRESETS } from '../lib/presets';
import { CountField, Info, LengthField, Segmented } from './Fields';

interface Props {
  params: BaseplateParams;
  onChange: (p: Partial<BaseplateParams>) => void;
}

const STYLES = [
  { value: 'solid', label: 'Solid', help: 'Plain slab; your slicer fills it with infill. Strongest screw hold.' },
  { value: 'light', label: 'Light', help: 'Hollow underside: thin top skin over tubes around each hole, with ribs. About 25% less filament and faster to print.' },
  { value: 'extra', label: 'Extra light', help: 'Thinner skin and fewer ribs. About 30% less filament. Best for lighter tools.' },
] as const;

const CONNECTORS: { value: ConnectorType; label: string; help: string }[] = [
  { value: 'none', label: 'None', help: 'Tiles just sit side by side. The drawer walls hold them in place.' },
  { value: 'dovetail', label: 'Dovetail', help: 'Tabs printed on one tile drop into sockets on the next. Locks in both directions.' },
  { value: 'round', label: 'Round', help: 'Jigsaw-style round tabs. A little more forgiving to push together than dovetails.' },
  { value: 'clip', label: 'Clip', help: 'Every tile gets pockets underneath; small separate clips join them. Keeps the most tiles identical.' },
];

function formatWeight(g: number) {
  return g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${Math.round(g)} g`;
}

export function Controls({ params, onChange }: Props) {
  const u = params.units;
  const bedPreset = BED_PRESETS.find((b) => b.width === params.bedWidth && b.depth === params.bedDepth);
  const drawerPreset = DRAWER_PRESETS.find((d) => d.width === params.drawerWidth && d.depth === params.drawerDepth);
  const [customBed, setCustomBed] = useState(!bedPreset);
  const showBedFields = customBed || !bedPreset;
  const customGrid = params.pitch !== TOOLGRID_PITCH || params.holeDiameter !== TOOLGRID_HOLE;
  const [gridUnlocked, setGridUnlocked] = useState(customGrid);
  const connector = CONNECTORS.find((c) => c.value === params.connector)!;
  const preset = shellPreset(params);
  const style = STYLES.find((x) => x.value === preset);
  // Filament estimate for each style, so the choice shows what it saves.
  const grams = (over: Partial<BaseplateParams>) => {
    const q = { ...params, ...over } as BaseplateParams;
    return layoutGrams(computeLayout(q), q);
  };
  const solidGrams = grams(SHELL_PRESETS.solid);

  return (
    <div className="controls">
      <section>
        <div className="section-head">
          <h3>Units</h3>
          <Segmented
            small
            value={params.units}
            onChange={(units) => onChange({ units })}
            options={[
              { value: 'mm', label: 'mm' },
              { value: 'in', label: 'inches' },
            ]}
          />
        </div>
      </section>

      <section>
        <h3>1 · Drawer inside size</h3>
        <select
          value={drawerPreset?.name ?? ''}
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
          <LengthField label="Width" value={params.drawerWidth} units={u} min={10} onCommit={(v) => onChange({ drawerWidth: v })} hint="Left to right, measured wall to wall inside the drawer." />
          <LengthField label="Depth" value={params.drawerDepth} units={u} min={10} onCommit={(v) => onChange({ drawerDepth: v })} hint="Front to back, measured wall to wall inside the drawer." />
        </div>
        {u === 'in' && <p className="muted small">Fractions work too, like 37 1/16.</p>}
      </section>

      <section>
        <h3>2 · Printer</h3>
        <select
          value={showBedFields ? '__custom' : bedPreset!.name}
          onChange={(e) => {
            if (e.target.value === '__custom') return setCustomBed(true);
            const b = BED_PRESETS.find((x) => x.name === e.target.value);
            if (b) {
              setCustomBed(false);
              onChange({ bedWidth: b.width, bedDepth: b.depth });
            }
          }}
        >
          {BED_PRESETS.map((b) => (
            <option key={b.name} value={b.name}>
              {b.name}
            </option>
          ))}
          <option value="__custom">Custom bed size…</option>
        </select>
        {showBedFields && (
          <div className="row2">
            <LengthField label="Bed width" value={params.bedWidth} units={u} min={50} onCommit={(v) => onChange({ bedWidth: v })} />
            <LengthField label="Bed depth" value={params.bedDepth} units={u} min={50} onCommit={(v) => onChange({ bedDepth: v })} />
          </div>
        )}
      </section>

      <section>
        <h3>3 · How tiles connect</h3>
        <Segmented value={params.connector} onChange={(connector) => onChange({ connector })} options={CONNECTORS.map((c) => ({ value: c.value, label: c.label }))} />
        <p className="muted small help">{connector.help}</p>
      </section>

      <section>
        <h3>4 · Plate style</h3>
        <Segmented
          value={preset === 'custom' ? ('' as 'solid') : preset}
          onChange={(v) => onChange({ ...SHELL_PRESETS[v] })}
          options={STYLES.map((x) => {
            const g = grams(SHELL_PRESETS[x.value]);
            return {
              value: x.value,
              label: (
                <span className="style-opt">
                  {x.label}
                  <span className="style-g">{formatWeight(g)}</span>
                </span>
              ),
            };
          })}
        />
        <p className="muted small help">
          {style ? style.help : `Custom hollow settings (see Advanced) · ${Math.round((1 - grams({}) / solidGrams) * 100)}% less than solid.`}
        </p>
      </section>

      <details className="advanced">
        <summary>Advanced settings</summary>

        <div className="adv-group">
          <h4>Layout</h4>
          <Segmented
            small
            value={params.layoutMode}
            onChange={(layoutMode) => onChange({ layoutMode })}
            options={[
              { value: 'standard', label: 'Full tiles + edge pieces', title: 'Same-size tiles everywhere; odd sizes only along one side and one end' },
              { value: 'balanced', label: 'Even split', title: 'All tiles close to the same size, grid centred in the drawer' },
            ]}
          />
          {params.layoutMode === 'standard' && (
            <>
            <p className="muted small help">Put the odd-sized edge pieces on:</p>
            <div className="row2 tight">
              <div>
                <Segmented
                  small
                  value={params.edgeSideX}
                  onChange={(edgeSideX) => onChange({ edgeSideX })}
                  options={[
                    { value: 'left', label: 'Left' },
                    { value: 'right', label: 'Right' },
                  ]}
                />
              </div>
              <div>
                <Segmented
                  small
                  value={params.edgeSideY}
                  onChange={(edgeSideY) => onChange({ edgeSideY })}
                  options={[
                    { value: 'front', label: 'Front' },
                    { value: 'back', label: 'Back' },
                  ]}
                />
              </div>
            </div>
            </>
          )}
        </div>

        <div className="adv-group">
          <h4>Plate</h4>
          <div className="row2">
            <LengthField label="Thickness" value={params.thickness} units={u} min={2} onCommit={(v) => onChange({ thickness: v })} hint="Official Toolgrid boards are 9.5 mm. Thinner prints faster, but make sure holder screws won't poke out the bottom." />
            <LengthField label="Gap to drawer walls" value={params.wallClearance} units={u} onCommit={(v) => onChange({ wallClearance: v })} />
          </div>
          {params.thickness < 7.9 && <p className="warn">Thinner than 8 mm: check your holder screws won't poke through the bottom.</p>}
          <div className="row2">
            <LengthField label="Gap between tiles" value={params.seamGap} units={u} onCommit={(v) => onChange({ seamGap: v })} hint="Total gap at each seam so printed tiles don't bind." />
            <LengthField label="Bed margin" value={params.bedMargin} units={u} onCommit={(v) => onChange({ bedMargin: v })} hint="Room kept free around each tile on the bed for brim and skirt." />
          </div>
        </div>

        {params.shell !== 'solid' && (
          <div className="adv-group">
            <h4>Hollow underside</h4>
            <div className="row2">
              <LengthField label="Top skin" value={params.shellSkin} units={u} min={0.4} onCommit={(v) => onChange({ shellSkin: v })} hint="Solid layer on top. Use a multiple of your layer height." />
              <LengthField label="Wall thickness" value={params.shellWall} units={u} min={0.4} onCommit={(v) => onChange({ shellWall: v })} hint="Tubes around holes and ribs. 0.84 mm is two lines with a 0.4 mm nozzle." />
            </div>
            <CountField label="Rib on every" value={params.shellRibEvery} suffix="rows" min={1} max={20} onCommit={(v) => onChange({ shellRibEvery: v })} hint="A stiffening rib along every Nth row and column of holes." />
          </div>
        )}

        {params.connector !== 'none' && (
          <div className="adv-group">
            <h4>Connectors</h4>
            <div className="row2">
              <CountField label="Spacing" value={params.connectorEvery} suffix="holes" min={1} max={50} onCommit={(v) => onChange({ connectorEvery: v })} hint="One connector every this many holes along a seam." />
              <LengthField label="Fit clearance" value={params.connectorFit} units={u} onCommit={(v) => onChange({ connectorFit: v })} hint="Gap per side between a tab or clip and its socket. Raise it if they're too tight." />
            </div>
          </div>
        )}

        <div className="adv-group">
          <div className="section-head">
            <h4>
              Toolgrid grid <Info text="Locked to the Toolgrid standard: 9.5 mm spacing, 4.0 mm holes. Only change this for non-standard holders or to tune pin fit." />
            </h4>
            <label className="check">
              <input
                type="checkbox"
                checked={gridUnlocked}
                onChange={(e) => {
                  setGridUnlocked(e.target.checked);
                  if (!e.target.checked) onChange({ pitch: TOOLGRID_PITCH, holeDiameter: TOOLGRID_HOLE });
                }}
              />
              Unlock
            </label>
          </div>
          <div className="row2">
            <LengthField label="Hole spacing" value={params.pitch} units={u} min={5} disabled={!gridUnlocked} onCommit={(v) => onChange({ pitch: v })} />
            <LengthField label="Hole diameter" value={params.holeDiameter} units={u} min={1} disabled={!gridUnlocked} onCommit={(v) => onChange({ holeDiameter: v })} />
          </div>
          <LengthField label="Hole lead-in chamfer" value={params.holeChamfer} units={u} onCommit={(v) => onChange({ holeChamfer: v })} />
        </div>
      </details>

      <button
        className="link"
        onClick={() => {
          setCustomBed(false);
          setGridUnlocked(false);
          onChange({ ...DEFAULT_PARAMS, units: params.units });
        }}
      >
        Reset to defaults
      </button>
    </div>
  );
}
