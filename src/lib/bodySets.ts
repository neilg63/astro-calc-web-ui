import { usePreferencesStore, type BodyChoice, type BodySetKey } from '../stores/preferences'

/** A ready-made set of bodies, offered as a button over the bodies list. */
export interface BodySet {
  key: Exclude<BodySetKey, 'custom'>
  /** The button's text; none for a set shown by its bodies' symbols alone. */
  label: string
  /** The bodies' symbols shown on the button, where it has no text. */
  icons?: string[]
  /** Whether a plus sign follows the text: the set before it, with the lunar nodes. */
  plus?: boolean
  /** What the set holds, as the button's tooltip. */
  tip: string
  keys: string[]
}

const LIGHTS = ['su', 'mo']
/** The seven of the classic sets, in the order of the days of the week. */
const CLASSIC = [...LIGHTS, 'ma', 'me', 'ju', 've', 'sa']
/** The extended sets go outwards from the Sun. */
const EXTENDED = [...LIGHTS, 'me', 've', 'ma', 'ju', 'sa', 'ur', 'ne', 'pl']
/** The lunar nodes as the classic order ends: Ketu, then Rahu. */
const CLASSIC_NODES = ['ke', 'ra']
/** The lunar nodes, north then south. */
const NODES = ['ra', 'ke']

export const BODY_SETS: BodySet[] = [
  { key: 'lights', label: '', icons: LIGHTS, tip: 'Sun and Moon', keys: LIGHTS },
  { key: 'classic', label: 'Classic', tip: 'Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn', keys: CLASSIC },
  { key: 'classic_plus', label: 'Classic', plus: true, tip: 'Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Ketu, Rahu', keys: [...CLASSIC, ...CLASSIC_NODES] },
  { key: 'extended', label: 'Extended', tip: 'Sun, Moon, Mercury to Pluto', keys: EXTENDED },
  { key: 'extended_plus', label: 'Extended', plus: true, tip: 'Sun, Moon, Mercury to Pluto with True and South Nodes', keys: [...EXTENDED, ...NODES] },
]

export const CUSTOM_TIP = 'Custom: choose the bodies one by one'

/** How a page narrows or orders the sets it offers. */
export interface BodySetOptions {
  /** Bodies the page never takes, left out of every set. */
  exclude?: string[]
  /** The order the page lists bodies in, where it is not the sets' own. */
  order?: string[]
}

/** The bodies of a set as a page takes them. */
export function bodySetKeys(key: BodySetKey, options: BodySetOptions = {}): string[] {
  const set = BODY_SETS.find((s) => s.key === key)
  if (!set) return []
  const keys = set.keys.filter((k) => !options.exclude?.includes(k))
  const order = options.order
  if (!order) return keys
  const place = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length + keys.indexOf(k))
  return [...keys].sort((a, b) => place(a) - place(b))
}

/**
 * The choice a list of bodies stands for before any has been made: the set that holds exactly
 * those bodies, or the bodies themselves as a custom list when no set does.
 */
export function inferBodyChoice(defaults: string[], options: BodySetOptions = {}): BodyChoice {
  const same = (keys: string[]) => keys.length === defaults.length && keys.every((k) => defaults.includes(k))
  const set = BODY_SETS.find((s) => same(bodySetKeys(s.key, options)))
  return { set: set?.key ?? 'custom', custom: [...defaults] }
}

/**
 * The choice of bodies kept for one page (or one pane of a page), by its id, in the
 * preferences store: it is still there on the next visit. Until a choice has been made there
 * it is the one the page's own default bodies stand for.
 */
export function useBodyChoice(view: string, defaults: string[], options: BodySetOptions = {}): BodyChoice {
  const prefs = usePreferencesStore()
  if (!prefs.bodySets[view]) prefs.bodySets[view] = inferBodyChoice(defaults, options)
  return prefs.bodySets[view]!
}

/** The bodies a page starts with: those of the choice kept for it, or its own defaults. */
export function initialBodies(view: string, defaults: string[], options: BodySetOptions = {}): string[] {
  const choice = useBodyChoice(view, defaults, options)
  return choice.set === 'custom' ? [...choice.custom] : bodySetKeys(choice.set, options)
}
