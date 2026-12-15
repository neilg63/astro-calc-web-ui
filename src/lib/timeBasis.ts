import { computed, ref } from 'vue'
import { formatUtcOffset } from '../api/geotz'
import { currentPlace, usePreferencesStore } from '../stores/preferences'
import type { JdDisplayMode } from './format'

/**
 * How result tables show their times: UTC, local clock time at the stored location's offset,
 * or Julian Day. One choice for the whole app, kept in the preferences. Until the user picks
 * one, times are local wherever the location's offset is known, and UTC otherwise.
 */

/** How many times are on screen that follow the shared choice; the selector shows when any are. */
export const shownTimes = ref(0)

/** A geographic coordinate for the note: whole degrees unpadded, minutes and seconds in two digits, then the hemisphere. */
function placeDms(value: number, positive: string, negative: string): string {
  const total = Math.round(Math.abs(value) * 3600)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${Math.floor(total / 3600)}° ${two(Math.floor((total % 3600) / 60))}' ${two(total % 60)}" ${value < 0 ? negative : positive}`
}

export function useTimeBasis() {
  const prefs = usePreferencesStore()
  /** Seconds east of UTC stored with the location, or null when none is known. */
  const offset = computed(() => (typeof prefs.tzOffset === 'number' && Number.isFinite(prefs.tzOffset) ? prefs.tzOffset : null))
  /** The choice in force: local time falls back to UTC while no offset is known. */
  const mode = computed<JdDisplayMode>(() => {
    // A stored 'utc' with nothing chosen is the old default, not a choice.
    const chosen = prefs.timesChosen || prefs.times !== 'utc'
    const wanted = chosen ? prefs.times : 'local'
    return wanted === 'local' && offset.value === null ? 'utc' : wanted
  })
  /** The selector's value: reads the basis in force, and picking one makes it the user's choice. */
  const choice = computed<JdDisplayMode>({
    get: () => mode.value,
    set: (value) => {
      prefs.times = value
      prefs.timesChosen = true
    },
  })
  const offsetLabel = computed(() => (offset.value === null ? '' : formatUtcOffset(offset.value)))
  /** e.g. `Local time: UTC +5h 30m`; where that is, is in `placeNote`. */
  const note = computed(() => {
    if (mode.value === 'jd') return 'Times are Julian Days (UT)'
    if (mode.value === 'utc') return 'Times are UTC'
    return `Local time: ${offsetLabel.value}`
  })
  /**
   * Where the local times are for: the coordinates, then the place's name where it has one,
   * e.g. `19° 04' 34" N, 72° 52' 39" E (Mumbai, Maharashtra (IN))`. Empty when times are not local.
   */
  const placeNote = computed(() => {
    if (mode.value !== 'local') return ''
    const name = currentPlace(prefs)?.text ?? ''
    const known = typeof prefs.lat === 'number' && typeof prefs.lng === 'number' && Number.isFinite(prefs.lat) && Number.isFinite(prefs.lng)
    if (!known) return name
    const at = `${placeDms(prefs.lat, 'N', 'S')}, ${placeDms(prefs.lng, 'E', 'W')}`
    return name ? `${at} (${name})` : at
  })
  return { offset, mode, choice, offsetLabel, note, placeNote }
}
