<script lang="ts">
import { defineComponent, h } from 'vue'
import { glyphParts } from '../lib/glyphs'

/**
 * A text with each astrological symbol in it wrapped in a span of its own, classed by what
 * it is: `glyph sign leo`, `glyph graha su`. With `svg`, for the inside of an SVG `<text>`,
 * the wrappers are `<tspan>`s.
 */
export default defineComponent({
  name: 'GlyphText',
  props: {
    text: { type: String, required: true },
    svg: { type: Boolean, default: false },
  },
  setup(props) {
    return () => glyphParts(props.text).map((part) => (part.glyph ? h(props.svg ? 'tspan' : 'span', { class: part.glyph }, part.text) : part.text))
  },
})
</script>
