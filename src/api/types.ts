/**
 * A date of a response. The API gives the Julian Day alone unless asked for another form
 * (`df`); older versions gave the UTC date-time and the Unix time beside it.
 */
export interface Moment {
  jd: number
  utc?: string | null
  unix?: number | null
}

/** What `ref=mc` or `ref=ic` adds to an answer: the crossing it starts from is its `date`. */
export interface SolarRefHead {
  ref?: 'mc' | 'ic'
  /** The next such crossing: the answer is the same for any moment before it. */
  next_ref_date?: Moment
}

export interface GeoJson {
  lat: number
  lng: number
  alt: number
}

export interface BodyRef {
  key: string
  name: string
  available: boolean
}

export interface StarRef {
  key: string
  name: string
  hip: number
  magnitude: number | null
}

export interface AyanamshaValue {
  key: string | null
  /** Older versions of the API only: the lexicon names an ayanamsha by its key. */
  name?: string
  value: number
}

export interface BodyPosition {
  key: string
  lng: number
  lat: number
  lng_speed: number
  lat_speed: number
  dist: number
  dist_speed: number
}

export interface IndexInfo {
  name: string
  version: string
  ephemeris_range: { from: Moment; to: Moment } | null
  station_table: boolean
  endpoints: string[]
}

export interface AspectTarget {
  angle: number
  orb: number
}

export interface AspectMatch {
  a: string
  b: string
  aspect: number
  orb: number
  /** Degrees from exact: negative when the two are closer together than the exact angle (older servers give no sign). */
  divergence: number
  separation: number
}

export interface HouseSet {
  system: string
  cusps: number[]
  fallback: string | null
}

export interface Angles {
  ascendant: number
  descendant: number
  mc: number
  ic: number
  armc: number
  /** The highest point of the ecliptic, 90° before the ascendant. Absent from older servers. */
  nonagesimal?: number
  vertex: number
  equasc: number
  coasc1: number
  coasc2: number
  polasc: number
}

export interface StationEntry {
  jd: number
  type: string
  speed: number
}

/** Where a `/timeline` sample falls among a body's stations (`stations=1`). */
export interface StationState {
  last?: string
  days_ago?: number
  next?: string
  days_until?: number
  shadow: 'pre' | 'post' | 'none'
}

/** A body's phenomena at a `/timeline` sample (`pheno=1`); the elongation is positive east of the Sun. */
export interface PhenoSample {
  illuminated: number
  elongation: number
  diameter: number
  magnitude: number | null
}

/** A `/timeline` sample of an ecliptic position, with what `stations=1` and `pheno=1` add. */
export interface MotionSample {
  jd: number
  lng: number
  lat: number
  lng_speed: number
  retrograde?: boolean
  station?: StationState
  pheno?: PhenoSample
  /** The body's place round the Sun at the same moment, where the answer was asked for both (`ps=hg`). */
  helio?: { lng: number; lat: number; dist: number }
}

/** An event of a body's motion in `/timeline`: a station, or `shadow-start` or `shadow-end`. */
export interface MotionEvent extends StationEntry {
  lng: number
}

export interface StationsForBody {
  key: string
  speed: number
  retrograde: boolean
  stations: StationEntry[]
}

export interface DayTransitsForBody {
  key: string
  day_start: Moment
  prev_set: Moment | null
  rise: Moment | null
  mc: Moment | null
  set: Moment | null
  ic: Moment | null
  next_rise: Moment | null
  min_alt: number
  max_alt: number
}

/** A phase of `/moon-phases`: when it falls, which it is and where the Moon is then. */
export interface MoonPhaseEntry {
  /** The moment, as a Julian Day (UT). */
  jd: number
  /** 1 new moon, 2 first quarter, 3 full moon, 4 last quarter. */
  phase: number
  /** The same, under the key older versions of the API used. */
  num?: number
  /** The Moon's ecliptic longitude at that moment. Absent from older versions of the API. */
  lng?: number
}

/** A tithi of `/tithis`: 1 to 30 from the new moon. */
export interface TithiInfo {
  num: number
  /** `shukla` or `krishna`; capitalised by older versions of the API. */
  paksha: string
  /** The day within the paksha, 1 to 15. */
  day: number
  /**
   * The phase in force as it begins, 1 (from the new moon) to 4 (from the last quarter).
   * Versions of the API without `phase_offset` gave it only where one begins, null elsewhere.
   */
  phase: number | string | null
  /** How many karanas into that phase it begins, 0 to 14: 0 for the 1st and the 16th. */
  phase_offset?: number
}

/** A karana of `/tithis`: 1 to 60 from the new moon, half a tithi. */
export interface KaranaInfo {
  num: number
  /** Such as `vishti`. Older versions of the API gave `name` instead. */
  key?: string
  name?: string
  tithi: number
  half: 1 | 2
  /** The phase in force as it begins, 1 to 4; null in versions of the API without `phase_offset` unless one begins then. */
  phase: number | string | null
  /** How many karanas into that phase it begins, 0 to 14: 0 for the 1st, 16th, 31st and 46th. */
  phase_offset?: number
}

/** A tithi or a karana with the moment it begins. */
/** The Moon's ecliptic longitude as a tithi or karana begins. Absent from older versions of the API. */
interface MoonAtStart {
  lng?: number
}
export type TithiEntry = Moment & TithiInfo & MoonAtStart
export type KaranaEntry = Moment & KaranaInfo & MoonAtStart

/** A body of `/nakshatra`: where its sidereal longitude falls among the 27 nakshatras. */
export interface NakshatraEntry {
  key: string
  /** Sidereal longitude. */
  lng: number
  /** 1 (Ashwini) to 27 (Revati). */
  num: number
  pada: number
  /** The ruling body's key, in Vimshottari order. */
  lord: string
  /** Degrees into the nakshatra, and the same as a part of the whole. */
  degrees: number
  fraction: number
  /**
   * The moments the body came into the nakshatra and leaves it, as Julian Days. Null where
   * not found within the search; the ascendant has neither.
   */
  start_jd?: number | null
  end_jd?: number | null
}

/** An item of `/nakshatras`: a nakshatra a body passes through, and the moment it enters. */
export interface NakshatraStep {
  /** 1 (Ashwini) to 27 (Revati). */
  num: number
  /** The ruling body's key, in Vimshottari order. */
  lord: string
  /** The moment the body enters it, as a Julian Day; null if not found for the one in force. */
  start_jd: number | null
  /** False where the body enters it moving backwards, at its end. */
  direct: boolean | null
}

export interface PhenoEntry {
  key: string
  phase_angle: number
  illuminated: number
  elongation: number
  diameter: number
  magnitude: number | null
}

export interface BodyLongitude {
  key: string
  lng: number
}

/** A position in all three coordinate systems (`cs=all`): ecliptic, equatorial and horizontal. */
export interface ExtendedBodyPosition extends BodyPosition {
  ras: number
  dcl: number
  /** Azimuth and altitude are null from a centre away from the Earth, where there is no horizon. */
  azi: number | null
  alt: number | null
  ras_speed: number
  dcl_speed: number
  azi_speed: number | null
  alt_speed: number | null
}

/** One local day of `/rise-sets`. Times are Julian Days (UT); `null` when the event does not happen that day. */
export interface RiseSetDay {
  day_start: number
  rise: number | null
  mc: number | null
  set: number | null
  ic: number | null
  alt_min: number
  alt_max: number
}

export interface RiseSetDaysForBody {
  key: string
  days: RiseSetDay[]
}

export interface RiseSetOptionsJson {
  disc: string
  refraction: boolean
  pressure: number | null
  temp: number | null
  fixed: boolean
  horizon: number | null
  twilight: string | null
  dip: boolean
  geocentric: boolean
  ignore_latitude: boolean
}

export interface BulkLabel {
  ref: string
  /** Seconds the record's own time was ahead of UTC, where it gave one. */
  tzo?: number | null
  tags?: unknown
}

export interface BulkChart extends BulkLabel {
  date: Moment
  geo: GeoJson
  engine: string
  bodies: BodyPosition[]
}

export interface BulkAspectHit {
  a: string
  b: string
  lng_a: number
  lng_b: number
  aspect: number
  orb: number
  /** Degrees from exact: negative when the two are closer together than the exact angle (older servers give no sign). */
  divergence: number
}

/** One-to-many matches carry the target's own `ref`; pairs and many-to-many carry `a` and `b`. */
export interface BulkMatch {
  ref?: string
  tags?: unknown
  a?: BulkLabel
  b?: BulkLabel
  closest: number
  aspects: BulkAspectHit[]
}

export interface BulkError {
  ref?: string | null
  index?: number
  /** The sheet row, when the records came from a spreadsheet. */
  row?: number
  error: string
}

/** Which column of a spreadsheet feeds each field of a record; every value is a column key. */
export interface SheetFieldMap {
  ref?: string
  dt?: string
  date?: string
  time?: string
  jd?: string
  offset?: string
  offset_min?: string
  tzo?: string
  lat?: string
  lng?: string
  latlng?: string
  alt?: string
  /** Tag name to column, or to a column whose cells are parted into a list. */
  tags?: Record<string, string | { column: string; split?: string }>
}

/** How a spreadsheet is read and fitted to the records of a bulk request. */
export interface SheetMapping {
  sheet?: string | number
  header_row?: number
  date_order?: 'dmy' | 'mdy'
  decimal_comma?: boolean
  record?: SheetFieldMap
  a?: SheetFieldMap
  b?: SheetFieldMap
  source_row?: number
  /** The offset from UTC, in seconds, of every time that has none of its own. */
  tzo?: number
  /** The mapping the other way round, column to field: `{ partner_a_gender: 'a.tags.gender' }`. */
  columns?: Record<string, string | { field: string; format?: string }>
}

/** A row of a spreadsheet as the record a mapping makes of it. */
export interface SheetRecord {
  ref: string
  lat: number
  lng: number
  jd: number
  alt?: number
  tzo?: number
  tags?: Record<string, unknown>
}

/** `/bulk/sheet/preview`: a spreadsheet's columns and first rows, with a mapping for them. */
export interface SheetPreview {
  file: { name: string; extension: string; bytes: number }
  sheets: string[]
  header_row: number
  first_row: number
  /** Each column, with the field it feeds under the mapping: `a.ref`, `tags.gender[]`, or none. */
  columns: { key: string; sample: unknown[]; target: string | null }[]
  rows: { row: number; values: Record<string, unknown> }[]
  target: { key: string; endpoint: string; roles: string[] }
  mapping: SheetMapping
  suggested: boolean
  problems: string[]
  /** How each record's mapped date and time columns are written, as far as the sheet shows. */
  formats: Record<string, { date: SheetDateFormat | null; time: SheetTimeFormat | null }>
  items: { row: number; item: SheetRecord | { a: SheetRecord; b: SheetRecord } }[]
  errors: { row: number; error: string }[]
  blank: number
}

/** The shape of a column's dates: `d/m/Y`, with the order and separator found in the cells. */
export interface SheetDateFormat {
  column: string
  pattern: string
  order: 'dmy' | 'mdy' | 'ymd'
  separator: string | null
  /** False where every date could be read either way round, so the order is a guess. */
  settled: boolean
  example: string | null
}

/** The shape of a column's times: `H.M`, and whether they are all bare numbers such as 17.45. */
export interface SheetTimeFormat {
  column: string
  pattern: string
  example: string
  /** True where a time could as well be hours as a decimal: only the user can say. */
  numeric: boolean
}

/** What a `…/sheet` bulk reply says of the spreadsheet it read. */
export interface SheetSummary {
  file: string
  rows: number
  used: number
  blank: number
  source_row?: number
}

/** A transposed point of `/transposed-positions`: `key` is `tp:` and the source body's key. */
export interface TransposedPosition extends ExtendedBodyPosition {
  source: string
}

export interface TransposedTransitsForBody {
  key: string
  source: string
  lng: number
  lat: number
  days: RiseSetDay[]
}

/** The head shared by the transposed endpoints. The points are given in the topocentric view only. */
export interface TransposedHead {
  date: Moment
  geo: GeoJson
  historic_date: Moment
  historic_geo: GeoJson | null
  ps: string
  points?: Angles
  historic_points?: Angles
}
