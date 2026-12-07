import { usePreferencesStore } from '../stores/preferences'
import { julToDateParts, julToDateTimeString, type DateParts } from './julian-date'

/**
 * How local dates and clock times are written for reading. Left to itself the app follows
 * the browser's locale, through `Intl`; the settings can fix the order of a date and the
 * clock independently of each other.
 *
 * This is for local times on show only. UTC times, Julian Days, form inputs, exports and
 * anything labelled ISO stay `YYYY-MM-DD hh:mm:ss` whatever is chosen here.
 */

/** `auto` follows the locale; the others are `2026-12-07`, `07/12/2026`, `07.12.2026`, `12/07/2026`. */
export type DateFormatChoice = 'auto' | 'ymd' | 'dmy_slash' | 'dmy_dot' | 'mdy_slash'
/** `auto` follows the locale; `h24` is `19:34:05` and `h12` is `7:34:05 PM`. */
export type TimeFormatChoice = 'auto' | 'h24' | 'h12'

export const DATE_FORMATS: { key: DateFormatChoice; label: string }[] = [
  { key: 'auto', label: 'Automatic (browser locale)' },
  { key: 'ymd', label: '2026-12-07' },
  { key: 'dmy_slash', label: '07/12/2026' },
  { key: 'dmy_dot', label: '07.12.2026' },
  { key: 'mdy_slash', label: '12/07/2026' },
]

export const TIME_FORMATS: { key: TimeFormatChoice; label: string }[] = [
  { key: 'auto', label: 'Automatic (browser locale)' },
  { key: 'h24', label: '24 hour clock' },
  { key: 'h12', label: 'AM/PM' },
]

const two = (n: number) => String(n).padStart(2, '0')

/** The parts as a `Date` whose UTC fields are the parts themselves, for `Intl` to format as UTC. */
function asUtcDate(parts: DateParts): Date {
  const date = new Date(Date.UTC(2000, parts.month - 1, parts.day, parts.hours, parts.minutes, parts.seconds))
  // Set apart, so that a year below 100 is not read as one of the 1900s.
  date.setUTCFullYear(parts.year)
  return date
}

/** `Intl` formatters by their options: making one is slow, and tables hold many times. */
const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options)
  let made = formatters.get(key)
  if (!made) {
    made = new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' })
    formatters.set(key, made)
  }
  return made
}

/** Only years the locale's own formats write plainly: others are given as `YYYY-MM-DD`. */
const plainYear = (year: number) => year >= 1 && year <= 9999

/** A calendar date in the chosen form: `07/12/2026`. */
export function formatDateParts(parts: DateParts, choice: DateFormatChoice = 'auto'): string {
  const year = String(parts.year).padStart(4, '0')
  const month = two(parts.month)
  const day = two(parts.day)
  switch (choice === 'auto' && !plainYear(parts.year) ? 'ymd' : choice) {
    case 'ymd':
      return `${year}-${month}-${day}`
    case 'dmy_slash':
      return `${day}/${month}/${year}`
    case 'dmy_dot':
      return `${day}.${month}.${year}`
    case 'mdy_slash':
      return `${month}/${day}/${year}`
    default:
      return formatter({ year: 'numeric', month: '2-digit', day: '2-digit' }).format(asUtcDate(parts))
  }
}

/** A clock time in the chosen form: `19:34:05`, `7:34:05 PM`; without the seconds if `seconds` is false. */
export function formatTimeParts(parts: DateParts, choice: TimeFormatChoice = 'auto', seconds = true): string {
  const tail = `:${two(parts.minutes)}${seconds ? `:${two(parts.seconds)}` : ''}`
  switch (choice) {
    case 'h24':
      return `${two(parts.hours)}${tail}`
    case 'h12':
      return `${parts.hours % 12 || 12}${tail} ${parts.hours < 12 ? 'AM' : 'PM'}`
    default:
      return formatter({ hour: '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}) }).format(asUtcDate(parts))
  }
}

/**
 * Formatters of local times that follow the settings. Each takes a Julian Day and the
 * clock's offset in seconds east of UTC; a value that is no date is given as an empty string.
 */
export function useDateFormat() {
  const prefs = usePreferencesStore()
  const date = (jd: number, tzOffset = 0): string => {
    const parts = julToDateParts(jd, tzOffset)
    return parts ? formatDateParts(parts, prefs.dateFormat) : ''
  }
  const time = (jd: number, tzOffset = 0, seconds = true): string => {
    const parts = julToDateParts(jd, tzOffset)
    return parts ? formatTimeParts(parts, prefs.timeFormat, seconds) : ''
  }
  const dateTime = (jd: number, tzOffset = 0, seconds = true): string => {
    const parts = julToDateParts(jd, tzOffset)
    return parts ? `${formatDateParts(parts, prefs.dateFormat)} ${formatTimeParts(parts, prefs.timeFormat, seconds)}` : ''
  }
  /** The same moment as `YYYY-MM-DD hh:mm:ss`, for the `datetime` of a `<time>` and for tooltips. */
  const iso = (jd: number, tzOffset = 0): string => julToDateTimeString(jd, tzOffset)
  return { date, time, dateTime, iso }
}
