import { defineStore } from 'pinia'
import type { DateFormatChoice, TimeFormatChoice } from '../lib/dateFormat'
import type { PerspectiveKey } from '../lib/perspectives'

const STORAGE_KEY = 'astro-calc-web-ui.preferences.v1'

/** The astro-calc-api server the site talks to: `VITE_API_BASE` at build time, or the demo server. */
export const API_BASE: string = import.meta.env.VITE_API_BASE || 'https://astrocalc.multifaceted.info'

export interface AspectDef {
  angle: number
  orb: number
}

/** The date-time last used in a form: "now", a date-time string (UTC) or a Julian Day. */
export interface MomentChoice {
  mode: 'now' | 'dt' | 'jd'
  /** `YYYY-MM-DDThh:mm:ss`, read as UTC. */
  dt: string
  jd: number
  /** Whether a date-time or Julian Day given is Terrestrial Time (TT), not Universal Time. */
  tt: boolean
  /** Whether a date-time is typed as UTC even where the place's local time is known. */
  utc: boolean
}

/** A place chosen from the place search, with the coordinates it set and its time zone. */
export interface PlaceChoice {
  /** Display name, e.g. `Dunfermline, Scotland (GB)`. */
  text: string
  /** IANA zone name, e.g. `Europe/London`. */
  zone: string
  lat: number
  lng: number
  /** Whether the browser gave it, and the user did not choose it: it then follows the visitor. */
  detected?: boolean
}

/** Coordinates that a place search writes to, with the place it last chose. */
export interface PlaceTarget {
  lat: number
  lng: number
  alt: number
  place: PlaceChoice | null
  /** Seconds east of UTC at this location for the form's moment; null when not known. */
  tzOffset: number | null
  /** Whether `tzOffset` was typed by hand, not taken from the place's time zone. */
  tzManual: boolean
}

/** The remembered place, as long as the coordinates are still the ones it set. */
export function currentPlace(target: PlaceTarget): PlaceChoice | null {
  const place = target.place
  return place && place.lat === target.lat && place.lng === target.lng ? place : null
}

/** The historic (source) moment and place of transposed points: typically a birth. */
export interface HistoricChoice {
  mode: 'dt' | 'jd'
  /** `YYYY-MM-DDThh:mm:ss`, read as UTC. */
  dt: string
  jd: number
  lat: number
  lng: number
  alt: number
  /** The place last chosen by name; it applies only while the coordinates are still its own. */
  place: PlaceChoice | null
  tzOffset: number | null
  tzManual: boolean
}

/** A ready-made set of bodies, or `custom` for a list chosen body by body. */
export type BodySetKey = 'lights' | 'classic' | 'classic_plus' | 'extended' | 'extended_plus' | 'custom'

/** The bodies chosen on one page: a set, and the custom list kept for when `custom` is chosen. */
export interface BodyChoice {
  set: BodySetKey
  custom: string[]
}

export interface PreferencesState {
  /** The API server: set when the site is built (see `API_BASE`), never chosen by the user. */
  apiBase: string
  /** Whether the browser was already asked for the visitor's own location, and answered. */
  locationAsked: boolean
  lat: number
  lng: number
  alt: number
  /** The place last chosen by name; it applies only while the coordinates are still its own. */
  place: PlaceChoice | null
  /** Seconds east of UTC at the location for the moment in the form; null when not known. */
  tzOffset: number | null
  /** Whether `tzOffset` was typed by hand, not taken from the place's time zone. */
  tzManual: boolean
  /** How result tables show times: UTC, local time at `tzOffset`, or Julian Day. */
  times: 'utc' | 'local' | 'jd'
  /** Whether `times` was picked by the user; until then local time is shown when an offset is known. */
  timesChosen: boolean
  /** How a local date is written: as the browser's locale has it, or one fixed order. */
  dateFormat: DateFormatChoice
  /** How a local clock time is written: as the locale has it, 24 hour or AM/PM. */
  timeFormat: TimeFormatChoice
  tzOffsetHours: number
  /** The date-time last used, shared by every page and kept between visits. */
  moment: MomentChoice
  /** The historic moment and place last used on the transposed pages. */
  historic: HistoricChoice
  cs: 'ecl' | 'equ' | 'hor'
  ps: PerspectiveKey
  /** The colour scheme: the system's or browser's own, or one chosen with the switcher. */
  theme: 'system' | 'light' | 'dark'
  /** Which set of defaults the stored preferences were made under: see `DEFAULTS_VERSION`. */
  defaultsVersion: number
  ayanamshas: string[]
  sidereal: boolean
  houseSystems: string[]
  aspects: AspectDef[]
  defaultOrb: number
  /** Whether a page calculates by itself, as it opens and once a changed control is left. */
  autoRecalc: boolean
  /** Whether the control form at the head of each page is minimised to its one-line summary. */
  formMinimised: boolean
  /** Rows on a page of a result table; a table of no more rows shows no pagination controls. */
  perPage: number
  /** The bodies chosen on each page, by the page's id (`positions`, `nakshatras.timeline`). */
  bodySets: Record<string, BodyChoice>
}

/** 2: the default perspective became topocentric. 3: the default aspect orbs were halved. 4: pages recalculate by themselves. */
const DEFAULTS_VERSION = 4

/** The aspect orbs that were the defaults before version 3, as stored: `angle:orb`. */
const OLD_DEFAULT_ASPECTS = '0:8,180:8,90:8,120:8,150:3,60:6'

/** Where every visitor starts: London. */
export const DEFAULT_PLACE = { lat: 51.5074, lng: -0.1278, alt: 100 }

function defaults(): PreferencesState {
  return {
    apiBase: API_BASE,
    ...DEFAULT_PLACE,
    locationAsked: false,
    place: null,
    tzOffset: null,
    tzManual: false,
    times: 'utc',
    timesChosen: false,
    dateFormat: 'auto',
    timeFormat: 'auto',
    tzOffsetHours: 0,
    moment: { mode: 'now', dt: '', jd: 2451545.0, tt: false, utc: false },
    historic: { mode: 'dt', dt: '2000-01-01T12:00:00', jd: 2451545.0, ...DEFAULT_PLACE, place: null, tzOffset: null, tzManual: false },
    cs: 'ecl',
    ps: 'topo',
    theme: 'system',
    defaultsVersion: DEFAULTS_VERSION,
    ayanamshas: [],
    sidereal: false,
    houseSystems: ['W'],
    aspects: [
      { angle: 0, orb: 4 },
      { angle: 180, orb: 4 },
      { angle: 90, orb: 4 },
      { angle: 120, orb: 4 },
      { angle: 150, orb: 2 },
      { angle: 60, orb: 3 },
    ],
    defaultOrb: 4,
    autoRecalc: true,
    formMinimised: false,
    perPage: 120,
    bodySets: {},
  }
}

function loadFromStorage(): Partial<PreferencesState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Partial<PreferencesState>) : {}
  } catch {
    return {}
  }
}

export const usePreferencesStore = defineStore('preferences', {
  state: (): PreferencesState => {
    const base = defaults()
    const saved = loadFromStorage()
    // Preferences stored under the old defaults hold the old default perspective, not a choice.
    if ((saved.defaultsVersion ?? 1) < 2 && saved.ps === 'geo') delete saved.ps
    // Likewise the old default orbs: only values that are still exactly those defaults give way.
    if ((saved.defaultsVersion ?? 1) < 3) {
      if (saved.aspects?.map((a) => `${a.angle}:${a.orb}`).join() === OLD_DEFAULT_ASPECTS) delete saved.aspects
      if (saved.defaultOrb === 8) delete saved.defaultOrb
    }
    // It was off by default, so a stored "off" may be no more than that.
    if ((saved.defaultsVersion ?? 1) < 4) delete saved.autoRecalc
    saved.defaultsVersion = DEFAULTS_VERSION
    // The server is the build's, whatever an older version of the settings stored.
    delete saved.apiBase
    // `moment` and `historic` are merged field by field so that stored preferences from before they existed still load.
    return { ...base, ...saved, moment: { ...base.moment, ...(saved.moment ?? {}) }, historic: { ...base.historic, ...(saved.historic ?? {}) } }
  },
  getters: {
    /**
     * `lat,lng,alt` for the API. A cleared number box holds null, which must never reach the
     * query string: a blank altitude is left off, and without both a latitude and a longitude
     * there is no location at all (an empty string, which is dropped from the request).
     */
    loc(state): string {
      const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
      if (!isNumber(state.lat) || !isNumber(state.lng)) return ''
      return isNumber(state.alt) ? `${state.lat},${state.lng},${state.alt}` : `${state.lat},${state.lng}`
    },
  },
  actions: {
    persist() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.$state))
      } catch {
        // localStorage unavailable (private mode, quota) — preferences just won't persist.
      }
    },
    resetToDefaults() {
      this.$patch(defaults())
    },
  },
})

export function installPreferencesPersistence(store: ReturnType<typeof usePreferencesStore>) {
  store.$subscribe(() => store.persist())
}
