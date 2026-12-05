/** Symbols and display names of the Moon's phases, by the API's number: 1 new moon to 4 last quarter. */
export const MOON_PHASES: Record<number, { icon: string; label: string }> = {
  1: { icon: '●', label: 'New moon' },
  2: { icon: '☽', label: 'First quarter' },
  3: { icon: '○', label: 'Full moon' },
  4: { icon: '☾', label: 'Last quarter' },
}

/** The names older versions of the API gave in place of the numbers. */
const OLD_NAMES = ['New', 'FirstQuarter', 'Full', 'LastQuarter']

/** A phase as a number 1 to 4, from the API's `phase` (or the name or `num` of older versions); null if none. */
export function phaseNumber(phase: number | string | null | undefined, num?: number): number | null {
  if (typeof phase === 'number') return phase
  if (typeof phase === 'string') return OLD_NAMES.indexOf(phase) + 1 || null
  return num ?? null
}
