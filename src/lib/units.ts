import { MM_PER_IN, type Units } from './params';

/** mm → number shown in the chosen units. */
export function toUnits(mm: number, units: Units): number {
  return units === 'in' ? mm / MM_PER_IN : mm;
}

/** Format a length for display, trimming trailing zeros. */
export function formatLength(mm: number, units: Units, digits?: number): string {
  const v = toUnits(mm, units);
  const d = digits ?? (units === 'in' ? 3 : 2);
  return String(Number(v.toFixed(d)));
}

export function unitLabel(units: Units) {
  return units === 'in' ? 'in' : 'mm';
}

/**
 * Parse what someone typed into a length box and return mm.
 * Accepts decimals ("37.25"), fractions ("3/8") and mixed numbers
 * ("37 1/16" or "37-1/16"). Returns null while the text isn't a number yet.
 */
export function parseLength(text: string, units: Units): number | null {
  const v = parseNumber(text);
  if (v === null) return null;
  return units === 'in' ? v * MM_PER_IN : v;
}

export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/["”]|in$|mm$/i, '').trim();
  if (!t) return null;
  const mixed = t.match(/^(\d+(?:\.\d+)?)[\s-]+(\d+)\s*\/\s*(\d+)$/);
  if (mixed) {
    const den = Number(mixed[3]);
    return den ? Number(mixed[1]) + Number(mixed[2]) / den : null;
  }
  const frac = t.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) {
    const den = Number(frac[2]);
    return den ? Number(frac[1]) / den : null;
  }
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
