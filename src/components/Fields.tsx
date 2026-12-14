import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Units } from '../lib/params';
import { formatLength, parseLength, parseNumber, unitLabel } from '../lib/units';

interface LengthFieldProps {
  label: string;
  /** Value in mm. */
  value: number;
  units: Units;
  onCommit: (mm: number) => void;
  /** Smallest allowed value in mm. */
  min?: number;
  hint?: string;
  disabled?: boolean;
}

/**
 * A length input that lets you clear and retype freely. It only pushes a new
 * value up when the text parses to a valid number, and tidies the text when
 * you leave the box.
 */
export function LengthField({ label, value, units, onCommit, min = 0, hint, disabled }: LengthFieldProps) {
  return (
    <TextNumber
      label={label}
      display={formatLength(value, units)}
      parse={(t) => parseLength(t, units)}
      valid={(mm) => mm >= min}
      onCommit={onCommit}
      suffix={unitLabel(units)}
      hint={hint}
      disabled={disabled}
      inputMode={units === 'in' ? 'text' : 'decimal'}
    />
  );
}

interface CountFieldProps {
  label: string;
  value: number;
  onCommit: (n: number) => void;
  min?: number;
  max?: number;
  suffix?: string;
  hint?: string;
}

export function CountField({ label, value, onCommit, min = 1, max = 999, suffix, hint }: CountFieldProps) {
  return (
    <TextNumber
      label={label}
      display={String(value)}
      parse={(t) => {
        const n = parseNumber(t);
        return n === null ? null : Math.round(n);
      }}
      valid={(n) => n >= min && n <= max}
      onCommit={onCommit}
      suffix={suffix}
      hint={hint}
      inputMode="numeric"
    />
  );
}

function TextNumber(props: {
  label: string;
  display: string;
  parse: (t: string) => number | null;
  valid: (v: number) => boolean;
  onCommit: (v: number) => void;
  suffix?: string;
  hint?: string;
  disabled?: boolean;
  inputMode: 'decimal' | 'numeric' | 'text';
}) {
  const { label, display, parse, valid, onCommit, suffix, hint, disabled, inputMode } = props;
  const [text, setText] = useState(display);
  const [focused, setFocused] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const parsed = parse(text);
  const bad = focused && text.trim() !== '' && (parsed === null || !valid(parsed));

  // Follow outside changes (unit switch, preset pick) while not typing.
  useEffect(() => {
    if (!focused) setText(display);
  }, [display, focused]);

  return (
    <label className={`field ${disabled ? 'disabled' : ''}`}>
      <span className="field-label">
        {label}
        {hint && <Info text={hint} />}
      </span>
      <span className={`field-input ${bad ? 'bad' : ''}`}>
        <input
          ref={ref}
          type="text"
          inputMode={inputMode}
          value={text}
          disabled={disabled}
          onFocus={(e) => {
            setFocused(true);
            e.target.select();
          }}
          onChange={(e) => {
            setText(e.target.value);
            const v = parse(e.target.value);
            if (v !== null && valid(v)) onCommit(v);
          }}
          onBlur={() => {
            setFocused(false);
            setText(display);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') ref.current?.blur();
            if (e.key === 'Escape') {
              setText(display);
              ref.current?.blur();
            }
          }}
        />
        {suffix && <span className="unit">{suffix}</span>}
      </span>
    </label>
  );
}

export function Info({ text }: { text: string }) {
  return (
    <span className="info" tabIndex={0} aria-label={text}>
      ?<span className="info-pop">{text}</span>
    </span>
  );
}

interface SegmentedProps<T extends string> {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  small?: boolean;
}

export function Segmented<T extends string>({ value, options, onChange, small }: SegmentedProps<T>) {
  return (
    <div className={`segmented ${small ? 'small' : ''}`} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? 'on' : ''}
          title={o.title}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
