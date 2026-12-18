import { LEXICON, houseSystemName } from './lexicon'

/** Names shorter than this are shown as they are. */
const SHORTEN_FROM = 12

/** The label of a house system: its name, or a shorter form when the name is 12 characters or more. */
export function shortHouseName(system: { system?: string; code?: string }): string {
  const code = system.system ?? system.code ?? ''
  const name = houseSystemName(code)
  return name.length < SHORTEN_FROM ? name : ((LEXICON.houseSystemsShort as Record<string, string>)[code] ?? name)
}

/** The full name with the API's letter, e.g. `Placidus (P)`. */
export function fullHouseName(system: { system?: string; code?: string }): string {
  const code = system.system ?? system.code ?? ''
  return `${houseSystemName(code)} (${code})`
}
