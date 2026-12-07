import { BODY_SYMBOLS } from './bodies'
import { ZODIAC_SIGNS } from './degrees'

/**
 * Class names of the spans that hold astrological symbols. Each is `glyph`, the set the
 * symbol belongs to and the symbol itself: `glyph sign leo`, `glyph graha su`. The symbols
 * are drawn from the astro-symbols font (see global.css), so they take the colour and
 * size of their span.
 */

/** The classes of a zodiac sign's symbol, by its index from Aries: `glyph sign leo`. */
export function signGlyphClass(signIndex: number): string {
  const sign = ZODIAC_SIGNS[((signIndex % 12) + 12) % 12]!
  return `glyph sign ${sign.name.toLowerCase()}`
}

/** The classes of a body's symbol, by its API key: `glyph graha su`. */
export function bodyGlyphClass(key: string): string {
  return `glyph graha ${key}`
}

/** U+FE0E, which asks for a symbol's text form; it stays with its symbol. */
const TEXT_FORM = '︎'

/** The classes of each symbol that can stand in running text. */
const CLASS_OF = new Map<string, string>()
ZODIAC_SIGNS.forEach((sign, i) => CLASS_OF.set(sign.symbol, signGlyphClass(i)))
// A symbol shared by several bodies is classed by the last of these that has it.
for (const key of ['as', 'mn', 'ms', 'ol', 'ia', ...Object.keys(BODY_SYMBOLS), 'ra', 'ke', 'ml']) {
  const symbol = BODY_SYMBOLS[key]?.replace(TEXT_FORM, '')
  if (symbol) CLASS_OF.set(symbol, bodyGlyphClass(key))
}

const SYMBOLS = new RegExp(`([${[...CLASS_OF.keys()].join('')}]${TEXT_FORM}?)`, 'u')

export interface GlyphPart {
  text: string
  /** The classes of the span, for a symbol; absent for the text between symbols. */
  glyph?: string
}

/** A text cut into its symbols and the text between them: `06 ♌ 12'` is three parts. */
export function glyphParts(text: string): GlyphPart[] {
  return text
    .split(SYMBOLS)
    .filter((part) => part !== '')
    .map((part) => {
      const glyph = CLASS_OF.get(part.replace(TEXT_FORM, ''))
      return glyph ? { text: part, glyph } : { text: part }
    })
}
