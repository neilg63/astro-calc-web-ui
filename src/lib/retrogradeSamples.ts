/**
 * Reading between the evenly spaced samples of a `/timeline` answer, as the drawings of a
 * retrograde do (the Retrograde Loop and its sister views).
 */
import { julToDateParts } from './julian-date'

/** An angle brought within −180° to 180°. */
export const turn = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180
/** An angle brought within 0° to 360°. */
export const mod360 = (a: number) => ((a % 360) + 360) % 360
export const between = (a: number, b: number, f: number) => a + (b - a) * f

/** The two samples either side of a moment, and how far it is from the first to the second. */
export function around<T extends { jd: number }>(list: T[], jd: number): { a: T; b: T; f: number } | null {
  if (list.length < 2) return null
  const step = list[1]!.jd - list[0]!.jd
  const place = Math.min(Math.max((jd - list[0]!.jd) / step, 0), list.length - 1)
  const i = Math.min(Math.floor(place), list.length - 2)
  return { a: list[i]!, b: list[i + 1]!, f: place - i }
}

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A UTC date as `9 Feb`, with its year if asked. */
export function shortDate(jd: number, year = false): string {
  const parts = julToDateParts(jd)
  return parts ? `${parts.day} ${MONTHS[parts.month - 1]}${year ? ` ${parts.year}` : ''}` : ''
}

/**
 * The first day of each month within a span, named with its year: `Mar 2027`. No more than
 * `most` of them are named, evenly spaced; the rest have an empty label.
 */
export function monthStarts(start: number, end: number, most = 12): { jd: number; label: string }[] {
  const months: { jd: number; label: string }[] = []
  const first = julToDateParts(start)
  if (!first) return months
  for (let n = 1; n < 60; n++) {
    const month = first.month - 1 + n
    const jd = Date.UTC(first.year, month, 1) / 86_400_000 + 2_440_587.5
    if (jd > end) break
    const year = first.year + Math.floor(month / 12)
    months.push({ jd, label: `${MONTHS[((month % 12) + 12) % 12]} ${year}` })
  }
  // A long span names every other month, or fewer.
  const every = Math.ceil(months.length / Math.max(most, 1))
  return months.map((m, i) => ({ ...m, label: i % every === 0 ? m.label : '' }))
}

export type RetrogradePhase = 'direct' | 'pre' | 'retro' | 'post'

/** A named moment of a retrograde, with the body's longitude then. */
export interface RetrogradeMarker {
  key: string
  label: string
  jd: number
  lng: number
}

/** The stations of a retrograde and the ends of its shadow, where they are known. */
export interface RetrogradeCycle {
  shadowStart: { jd: number; lng: number } | null
  retroStart: { jd: number; lng: number }
  retroEnd: { jd: number; lng: number }
  shadowEnd: { jd: number; lng: number } | null
}
