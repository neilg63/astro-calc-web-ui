<script setup lang="ts">
import { computed, inject } from 'vue'
import { formatDecimalDegrees, formatFullDms, formatLongitudeTooltip, formatSignTooltip, signDmsParts } from '../lib/degrees'
import { APPLIED_AYANAMSHA } from '../lib/zodiac'
import { TERRESTRIAL_VIEW } from '../lib/perspectives'
import { glyphParts, signGlyphClass } from '../lib/glyphs'
import GlyphText from './GlyphText.vue'

export type DegreeDisplayMode = 'sign' | 'dms' | 'decimal'

const props = withDefaults(
  defineProps<{
    /** Ecliptic longitude (or other 0–360 angle) in decimal degrees. */
    value: number
    /**
     * Which format is shown; the hover tooltip gives the sign name, full DMS and decimal degrees.
     * `sign` applies only to longitudes seen from the Earth: in a result panel whose response is
     * from another centre (the Sun, a planet, the barycentre) it is shown as `dms` instead.
     */
    mode?: DegreeDisplayMode
    /** Decimal places for the decimal format. */
    decimals?: number
    /**
     * Name of the ayanamsha this longitude is measured by, or null for tropical. Left out, it
     * follows the response of the result panel the value sits in.
     */
    ayanamsha?: string | null
    /**
     * What the tooltip adds. `full` (the default) names the sign and gives full DMS and decimal
     * degrees. `sign` is the variant for a value shown as full DMS: degrees within the sign
     * with its symbol, and decimal degrees.
     */
    tooltip?: 'full' | 'sign'
    /** Text put before the tooltip, e.g. a cusp's place in its set: `1/12`. */
    prefix?: string
  }>(),
  { mode: 'sign', decimals: 4, ayanamsha: undefined, tooltip: 'full' },
)

// Zodiac signs belong to the sky as seen from the Earth.
const terrestrial = inject(TERRESTRIAL_VIEW, null)
const shownMode = computed<DegreeDisplayMode>(() => (props.mode === 'sign' && terrestrial?.value === false ? 'dms' : props.mode))

/** By sign, the value is drawn in parts of fixed width, so that a column of them lines up. */
const signParts = computed(() => signDmsParts(props.value))

const formats = computed(() => ({
  sign: '',
  dms: formatFullDms(props.value),
  decimal: formatDecimalDegrees(props.value, props.decimals),
}))

const mainText = computed(() => formats.value[shownMode.value])
const panelAyanamsha = inject(APPLIED_AYANAMSHA, null)
const tooltipText = computed(() => {
  const zodiac = props.ayanamsha !== undefined ? props.ayanamsha : (panelAyanamsha?.value ?? null)
  const text = (props.tooltip === 'sign' || shownMode.value !== props.mode ? formatSignTooltip : formatLongitudeTooltip)(props.value, zodiac, props.decimals)
  return props.prefix ? `${props.prefix} · ${text}` : text
})
/** A tooltip that gives the position by sign has the sign's symbol in a span of its own. */
const tooltipHasGlyph = computed(() => glyphParts(tooltipText.value).some((part) => part.glyph))
</script>

<template>
  <b-tooltip :label="tooltipHasGlyph ? undefined : tooltipText" position="is-top" dashed class="degree-value" :class="`degree-value-${shownMode}`">
    <span v-if="shownMode === 'sign'" class="sign-dms"
      ><span class="sign-dms-deg">{{ signParts.deg }}</span><span class="sign-dms-symbol" :class="signGlyphClass(signParts.signIndex)">{{ signParts.symbol }}</span
      ><span class="sign-dms-min">{{ signParts.min }}'</span> <span class="sign-dms-sec">{{ signParts.sec }}"</span></span
    >
    <template v-else>{{ mainText }}</template>
    <template v-if="tooltipHasGlyph" #content><GlyphText :text="tooltipText" /></template>
  </b-tooltip>
</template>
