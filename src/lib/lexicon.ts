/**
 * The lexicon: every display name of an astrological or astronomical term, by category and
 * by the key or number the API identifies it with. The API gives identifiers only; names,
 * their spelling, transliteration and translation are kept here and nowhere else in the
 * app. Each category is a plain table, so a table per language, or a lexicon service, can
 * supply the same shape.
 *
 * Not here: the wording of the app's own controls (tabs, buttons, notes), and symbols, which
 * are not words.
 */
export const LEXICON = {
  // ---- Bodies and points ----
  bodies: {
    "su": 'Sun',
    "mo": 'Moon',
    "me": 'Mercury',
    "ve": 'Venus',
    "ea": 'Earth',
    "ma": 'Mars',
    "ju": 'Jupiter',
    "sa": 'Saturn',
    "ur": 'Uranus',
    "ne": 'Neptune',
    "pl": 'Pluto',
    "mn": 'Mean Node',
    "ra": 'True Node',
    "ms": 'Mean South Node',
    "ke": 'South Node',
    "ml": 'Mean Apogee',
    "ol": 'Osculating Apogee',
    "ia": 'Interpolated Apogee',
    "ip": 'Interpolated Perigee',
    "ch": 'Chiron',
    "ph": 'Pholus',
    "ce": 'Ceres',
    "pa": 'Pallas',
    "jn": 'Juno',
    "vs": 'Vesta',
    "io": 'Io',
    "eu": 'Europa',
    "ga": 'Ganymede',
    "cl": 'Callisto',
    "ti": 'Titan',
    "tr": 'Triton',
    "cn": 'Charon',
    "cu": 'Cupido',
    "ha": 'Hades',
    "ze": 'Zeus',
    "kr": 'Kronos',
    "ap": 'Apollon',
    "ad": 'Admetos',
    "vu": 'Vulkanus',
    "po": 'Poseidon',
    "is": 'Isis',
    "as": 'Ascendant',
  },
  /** Names astrologers use for bodies listed above under another name. */
  bodyAliases: { ra: 'Rahu', ke: 'Ketu' },
  /** The angles of a chart, as a table lists them. */
  angles: {
    ascendant: 'Ascendant',
    descendant: 'Descendant',
    mc: 'MC (midheaven)',
    ic: 'IC',
    armc: 'ARMC',
    nonagesimal: 'Nonagesimal (equal-house midheaven)',
    vertex: 'Vertex',
    equasc: 'Equatorial ascendant',
    coasc1: 'Co-ascendant 1',
    coasc2: 'Co-ascendant 2',
    polasc: 'Polar ascendant',
  },
  /** The same in a few letters, where space is short. */
  anglesShort: {
    ascendant: 'Trop. asc.',
    mc: 'MC',
    ic: 'IC',
    armc: 'ARMC',
    nonagesimal: 'Nonages.',
    vertex: 'Vertex',
    equasc: 'Equ. asc.',
    coasc1: 'Co-asc. 1',
    coasc2: 'Co-asc. 2',
    polasc: 'Pol. asc.',
  },
  /** What the short forms stand for, in full. */
  anglesFull: {
    ascendant: 'Tropical ascendant',
    mc: 'Midheaven',
    ic: 'Imum Coeli',
    armc: 'Right Ascension of Midheaven',
    nonagesimal: 'Nonagesimal: the highest point of the ecliptic, the equal-house midheaven',
    vertex: 'Vertex',
    equasc: 'Equatorial ascendant',
    coasc1: 'Co-ascendant 1',
    coasc2: 'Co-ascendant 2',
    polasc: 'Polar ascendant',
  },

  // ---- Zodiac and reference frames ----
  /** In order from Aries. */
  signs: ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'],
  /** By the two-letter key. */
  ayanamshas: {
    "lh": 'lahiri',
    "kr": 'krishnamurti',
    "ra": 'raman',
    "yu": 'yukteshwar',
    "jb": 'jnbhasin',
    "us": 'ushashashi',
    "sa": 'sassanian',
    "hi": 'hipparchos',
    "at": 'aldebaran 15 tau',
    "vm": 'valensmoon',
    "tc": 'true citra',
    "tr": 'true revati',
    "tp": 'true pushya',
    "tm": 'true mula',
    "ts": 'true sheoran',
    "gc": 'galcent cochrane',
    "gm": 'galcent mula wilhelm',
  },
  /** Where the observer is, by the `ps` key. */
  perspectives: {
    topo: 'Topocentric',
    geo: 'Geocentric',
    local: 'Local space (horizon)',
    helio: 'Heliocentric',
    seleno: 'Selenocentric',
    hermeo: 'Hermeocentric',
    cythero: 'Cytherocentric',
    areo: 'Areocentric',
    jovi: 'Jovicentric',
    crono: 'Cronocentric',
    bary: 'Barycentric',
  },
  perspectiveObservers: {
    topo: "A place on the Earth's surface",
    geo: 'Centre of the Earth',
    local: 'A place on the Earth, with azimuth from north and altitude',
    helio: 'Centre of the Sun',
    seleno: 'Centre of the Moon',
    hermeo: 'Centre of Mercury',
    cythero: 'Centre of Venus',
    areo: 'Centre of Mars',
    jovi: 'Centre of Jupiter',
    crono: 'Centre of Saturn',
    bary: 'Centre of mass of the solar system',
  },
  /** The two views of a paired answer. */
  pairedViews: { geoc: 'Geocentric', topo: 'Topocentric' },

  // ---- Houses ----
  /** By the house system's letter. */
  houseSystems: {
    "W": 'Whole Sign',
    "E": 'Equal',
    "V": 'Vehlow Equal',
    "O": 'Porphyry',
    "P": 'Placidus',
    "K": 'Koch',
    "B": 'Alcabitius',
    "C": 'Campanus',
    "R": 'Regiomontanus',
    "T": 'Polich/Page (Topocentric)',
    "M": 'Morinus',
    "X": 'Meridian (Axial Rotation)',
    "H": 'Horizontal (Azimuthal)',
    "U": 'Krusinski-Pisa-Goelzer',
    "G": 'Gauquelin Sectors',
  },
  /** Shorter forms of the longer names. */
  houseSystemsShort: { V: 'Vehlow', R: 'Regiomont.', T: 'Topocentric', X: 'Meridian', H: 'Horizontal', U: 'Krusinski', G: 'Gauquelin' },
  /** What each system does. */
  houseSystemNotes: {
    W: 'Each house is one whole sign, starting with the rising sign',
    E: '30° houses measured from the ascendant',
    V: 'Equal houses with the ascendant in the middle of house 1',
    O: 'Each quadrant split into three equal parts along the ecliptic',
    P: "Each quadrant's semi-arc split into three equal parts by time",
    K: 'Houses split by the time the midheaven degree takes to rise (birthplace system)',
    B: "The ascendant's diurnal arc split by right ascension",
    C: 'The prime vertical split into 30° arcs',
    R: 'The celestial equator split into 30° arcs',
    T: 'Polich-Page; a close approximation of Placidus',
    M: 'The equator split from the ARMC; ignores the ascendant',
    X: 'Axial: the equator split from the ARMC, cusp 10 on the midheaven',
    H: 'Azimuthal: the horizon split into 30° arcs',
    U: 'The great circle through the ascendant and zenith, split into 30° arcs',
    G: '36 sectors, divided by semi-arc as Placidus is, numbered clockwise from the ascendant',
  },

  // ---- Aspects and motion ----
  /** By key; an aspect is shown by its name in lower case. */
  aspects: {
    conjunction: 'conjunction',
    opposition: 'opposition',
    trine: 'trine',
    square: 'square',
    sextile: 'sextile',
    quincunx: 'quincunx',
    semisextile: 'semisextile',
    semisquare: 'semisquare',
    sesquisquare: 'sesquisquare',
    quintile: 'quintile',
    biquintile: 'biquintile',
    dectile: 'dectile',
    tridecile: 'tridecile',
    septile: 'septile',
    biseptile: 'biseptile',
    triseptile: 'triseptile',
    novile: 'novile',
    binovile: 'binovile',
    quadnovile: 'quadnovile',
  },
  /** The groups an aspect wheel's legend names. */
  aspectKinds: { conjunction: 'Conjunction', soft: 'Trine / sextile (soft)', hard: 'Square / opposition (hard)', minor: 'Other aspects' },
  /** The API's station types. */
  stationTypes: { peak: 'Peak speed', 'retro-start': 'Retrograde start', 'retro-peak': 'Peak retrograde', 'retro-end': 'Retrograde end' },
  /** The stretches of a retrograde cycle. */
  motionPhases: { direct: 'Direct', pre: 'Direct, in the pre-shadow', retro: 'Retrograde', post: 'Direct, in the post-shadow' },

  // ---- Moon and calendar ----
  /** By the API's number: 1 new moon to 4 last quarter. */
  moonPhases: { 1: 'New moon', 2: 'First quarter', 3: 'Full moon', 4: 'Last quarter' },
  /** From Sunday, as the API numbers them from 0. */
  weekdays: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  /** The API's kinds of day, in plain words. */
  dayKinds: {
    Normal: 'Ordinary day (the Sun rises and sets)',
    PolarDay: 'Midnight sun (no sunrise or sunset; bounded by lower meridian transits)',
    PolarNight: 'Polar night (no sunrise or sunset; bounded by upper meridian transits)',
  },

  /** The Sun's crossings of the meridian that a span may start from, by the API's `ref` key. */
  solarRefs: { mc: 'Solar noon', ic: 'Solar midnight' },

  // ---- Indian astrology ----
  /** In order: the first is nakshatra 1. */
  nakshatras: ['Ashwini', 'Bharani', 'Krittika', 'Rohini', 'Mrigashira', 'Ardra', 'Punarvasu', 'Pushya', 'Ashlesha', 'Magha', 'Purva Phalguni', 'Uttara Phalguni', 'Hasta', 'Chitra', 'Swati', 'Vishakha', 'Anuradha', 'Jyeshtha', 'Mula', 'Purva Ashadha', 'Uttara Ashadha', 'Shravana', 'Dhanishta', 'Shatabhisha', 'Purva Bhadrapada', 'Uttara Bhadrapada', 'Revati'],
  /** The first fourteen days of either paksha; the fifteenth is `purnima` or `amavasya`. */
  tithiDays: ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi'],
  tithiEnds: { purnima: 'Purnima', amavasya: 'Amavasya' },
  pakshas: { shukla: 'Shukla', krishna: 'Krishna' },
  karanas: {
    "bava": 'Bava',
    "balava": 'Balava',
    "kaulava": 'Kaulava',
    "taitila": 'Taitila',
    "gara": 'Gara',
    "vanija": 'Vanija',
    "vishti": 'Vishti',
    "shakuni": 'Shakuni',
    "chatushpada": 'Chatushpada',
    "naga": 'Naga',
    "kimstughna": 'Kimstughna',
  },
  /** The upagrahas, special lagnas and sphutas of `/sphutas`. */
  points: {
    "gulika": 'Gulika',
    "mandi": 'Mandi',
    "kala": 'Kala',
    "mrtyu": 'Mrtyu',
    "yamaghantaka": 'Yamaghantaka',
    "ardhaprahara": 'Ardhaprahara',
    "sri_lagna": 'Sri Lagna',
    "indu_lagna": 'Indu Lagna',
    "ghati_lagna": 'Ghati Lagna',
    "bhava_lagna": 'Bhava Lagna',
    "hora_lagna": 'Hora Lagna',
    "varnada_lagna": 'Varnada Lagna',
    "yogi_sphuta": 'Yogi Sphuta',
    "avayogi_sphuta": 'Avayogi Sphuta',
    "bija_sphuta": 'Bija Sphuta',
    "ksetra_sphuta": 'Ksetra Sphuta',
    "prana_sphuta": 'Prana Sphuta',
    "deha_sphuta": 'Deha Sphuta',
    "mrtyu_sphuta": 'Mrtyu Sphuta',
    "tri_sphuta": 'Tri Sphuta',
    "catu_sphuta": 'Catu Sphuta',
    "panca_sphuta": 'Panca Sphuta',
    "bhrgu_bindu": 'Bhrgu Bindu',
  },

  dashaSystems: {
    "vimshottari": 'Viṃśottari',
    "vimshottari_utpanna": 'Utpanna',
    "vimshottari_kshema": 'Kṣema',
    "vimshottari_adhana": 'Adhana',
    "shodshottari": 'Ṣoḍśottari',
    "dvadashottari": 'Dvadaśottari',
    "panchottari": 'Pañcottari',
    "shadabtika": 'Śadabtika',
    "chaturashitisama": 'Caturaśītisama',
    "dvisaptisama": 'Dvisaptisama',
    "shadtrimshasama": 'Ṣaḍtrimśasama',
    "ashtottari": 'Aṣṭottari',
    "shashtihayani": 'Ṣaṣṭihayani',
  },
  /** The points a dasha cycle may be counted from. */
  dashaSeeds: {
    "as": 'Asc',
    "su": 'Sun',
    "mo": 'Moon',
    "ma": 'Mars',
    "me": 'Mercury',
    "ju": 'Jupiter',
    "ve": 'Venus',
    "sa": 'Saturn',
    "ra": 'Rāhu',
    "ke": 'Ketu',
  },

  // ---- Hellenistic astrology ----
  lots: {
    "fortune": 'Fortune',
    "spirit": 'Spirit',
    "eros": 'Eros',
    "necessity": 'Necessity',
    "courage": 'Courage',
    "victory": 'Victory',
    "nemesis": 'Nemesis',
    "sex_female": 'Sex (Female)',
    "sex_male": 'Sex (Male)',
    "marriage": 'Marriage',
    "children": 'Children',
    "basis": 'Basis',
    "exaltation": 'Exaltation',
  },
} as const

type Table = Readonly<Record<string, string>>

/** A key in title case, for one the lexicon does not list: `new_point` becomes `New Point`. */
function fromKey(key: string): string {
  return key.replace(/(^|_)([a-z])/g, (_, gap: string, letter: string) => (gap ? ' ' : '') + letter.toUpperCase())
}

function lookup(table: Table, key: string | null | undefined): string | undefined {
  return key == null ? undefined : table[key]
}

/** A body's name by key; undefined for one not listed, such as a star or a catalogue object. */
export function bodyName(key: string | null | undefined): string | undefined {
  return lookup(LEXICON.bodies, key)
}

/** An ayanamsha's name by its two-letter key; undefined if not listed. */
export function ayanamshaName(key: string | null | undefined): string | undefined {
  return lookup(LEXICON.ayanamshas, key)
}

/** A house system's name by its letter; the letter itself if not listed. */
export function houseSystemName(code: string): string {
  return lookup(LEXICON.houseSystems, code) ?? code
}

/** The name of a crossing of the meridian by the Sun: `mc` or `ic`. */
export function solarRefName(key: string): string {
  return lookup(LEXICON.solarRefs, key) ?? key
}

/** A nakshatra's name by its number, 1 to 27. */
export function nakshatraName(num: number): string {
  return LEXICON.nakshatras[num - 1] ?? `Nakshatra ${num}`
}

/** A paksha's name: `shukla` or `krishna`, in any case. */
export function pakshaName(paksha: string): string {
  return lookup(LEXICON.pakshas, paksha.toLowerCase()) ?? paksha
}

/** A tithi's name without its paksha, by its number, 1 to 30: Pratipada to Chaturdashi, then Purnima (15) or Amavasya (30). */
export function tithiDayName(num: number): string {
  if (num === 15) return LEXICON.tithiEnds.purnima
  if (num === 30) return LEXICON.tithiEnds.amavasya
  return LEXICON.tithiDays[(num - 1) % 15] ?? `Tithi ${num}`
}

/** A karana's name by key, such as `vishti`. */
export function karanaName(key: string): string {
  return lookup(LEXICON.karanas, key.toLowerCase()) ?? fromKey(key)
}

/** The name of an upagraha, special lagna or sphuta by key. */
export function pointLabel(key: string): string {
  return lookup(LEXICON.points, key) ?? fromKey(key)
}

/** A Greek lot's name by key. */
export function lotName(key: string): string {
  return lookup(LEXICON.lots, key) ?? fromKey(key)
}

/** A sign's name by its index, 0 (Aries) to 11. */
export function signName(index: number): string {
  return LEXICON.signs[((index % 12) + 12) % 12]!
}

/** An aspect's name by key. */
export function aspectLabel(key: string): string {
  return lookup(LEXICON.aspects, key) ?? key
}

/** A station type's name by the API's key, such as `retro-start`. */
export function stationTypeName(type: string): string {
  return lookup(LEXICON.stationTypes, type) ?? type
}

/** A weekday's name by the API's number, 0 (Sunday) to 6. */
export function weekdayName(num: number): string {
  return LEXICON.weekdays[num] ?? String(num)
}

/** The API's kind of day in plain words; an unknown kind as it came. */
export function dayKindName(kind: string): string {
  return lookup(LEXICON.dayKinds, kind) ?? kind
}
