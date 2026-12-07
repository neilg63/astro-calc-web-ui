<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ZODIAC_SIGNS, signDmsParts } from '../lib/degrees'
import { signGlyphClass } from '../lib/glyphs'
import GlyphText from './GlyphText.vue'
import { shortHouseName } from '../lib/houses'
import type { HouseSet } from '../api/types'
import FullscreenToggle from './FullscreenToggle.vue'
import { useFullscreen } from '../lib/fullscreen'

/**
 * A chart dial that shows the houses of one system at a time, with buttons to move between
 * the systems of a result. The zodiac is fixed with the ascendant on the left; the cusps
 * swing from one system's places to the next.
 */
const props = defineProps<{
  sets: HouseSet[]
  /** The ascendant and midheaven, in the same zodiac as the cusps. */
  ascendant: number
  mc: number
}>()

/** The whole view can take the screen. */
const root = ref<HTMLElement | null>(null)
const fullscreen = useFullscreen(root)

const CX = 340
const CY = 270
const R_OUTER = 232
const R_SIGNS = 198
const R_INNER = 112
/** How far in the cusps of the angular houses reach. */
const R_ANGLE = 60
/** Milliseconds the cusps take to swing to another system. */
const SWING_MS = 550
/** The system shown first, where the result has it. */
const PREFERRED = 'P'

/** What each system does, by the API's letter. */
const NOTES: Record<string, string> = {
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
}

const rad = (deg: number) => (deg * Math.PI) / 180
const mod = (a: number, b: number) => ((a % b) + b) % b

/** Where a longitude falls at a radius: the ascendant on the left, longitude increasing anticlockwise. */
function point(lng: number, r: number): { x: number; y: number } {
  const t = rad(180 + (lng - props.ascendant))
  return { x: CX + r * Math.cos(t), y: CY - r * Math.sin(t) }
}

/** The letter of the system on show. */
const current = ref('')
const currentSet = computed(() => props.sets.find((s) => s.system === current.value) ?? props.sets[0] ?? null)

/** The cusps as drawn: those of the system on show, or on their way to them. */
const shown = ref<number[]>([])
let frame = 0
const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function show(system: string) {
  current.value = system
  const to = currentSet.value?.cusps ?? []
  cancelAnimationFrame(frame)
  // Twelve houses cannot turn into 36 sectors by moving: those change at once.
  if (reduceMotion || to.length !== shown.value.length) {
    shown.value = [...to]
    return
  }
  const from = [...shown.value]
  const turn = to.map((c, i) => mod(c - from[i]! + 180, 360) - 180)
  const began = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, (now - began) / SWING_MS)
    const eased = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
    shown.value = from.map((c, i) => mod(c + turn[i]! * eased, 360))
    if (k < 1) frame = requestAnimationFrame(step)
  }
  frame = requestAnimationFrame(step)
}

// A new result keeps the system on show where it still has it, and is drawn at once.
watch(
  () => props.sets,
  (sets) => {
    cancelAnimationFrame(frame)
    const keep = sets.find((s) => s.system === current.value) ?? sets.find((s) => s.system === PREFERRED) ?? sets[0]
    current.value = keep?.system ?? ''
    shown.value = [...(keep?.cusps ?? [])]
  },
  { immediate: true },
)
onBeforeUnmount(() => cancelAnimationFrame(frame))

/** The fixed ring: sign boundaries, a tick every five degrees and the signs' symbols. */
const signs = computed(() =>
  ZODIAC_SIGNS.map((sign, i) => ({
    ...sign,
    from: point(i * 30, R_SIGNS),
    to: point(i * 30, R_OUTER),
    at: point(i * 30 + 15, (R_OUTER + R_SIGNS) / 2),
    ticks: [5, 10, 15, 20, 25].map((k) => ({ from: point(i * 30 + k, R_SIGNS), to: point(i * 30 + k, R_SIGNS + 5) })),
  })),
)

const angles = computed(() =>
  (
    [
      ['AC', props.ascendant],
      ['DC', props.ascendant + 180],
      ['MC', props.mc],
      ['IC', props.mc + 180],
    ] as [string, number][]
  ).map(([label, lng]) => ({ label, from: point(lng, R_OUTER), to: point(lng, R_OUTER + 12), at: point(lng, R_OUTER + 26) })),
)

/** The houses as drawn: a wedge, the line of its cusp and its number. */
const houses = computed(() => {
  const cusps = shown.value
  const n = cusps.length
  // The 36 sectors run clockwise, against the zodiac.
  const clockwise = n === 36
  return cusps.map((cusp, i) => {
    const next = cusps[(i + 1) % n]!
    const span = clockwise ? mod(cusp - next, 360) : mod(next - cusp, 360)
    const a = clockwise ? cusp - span : cusp
    const b = clockwise ? cusp : cusp + span
    const p1 = point(a, R_SIGNS)
    const p2 = point(b, R_SIGNS)
    const p3 = point(b, R_INNER)
    const p4 = point(a, R_INNER)
    const large = span > 180 ? 1 : 0
    const angular = i % (n / 4) === 0
    return {
      number: i + 1,
      angular,
      odd: i % 2 === 1,
      path: `M${p1.x} ${p1.y}A${R_SIGNS} ${R_SIGNS} 0 ${large} 0 ${p2.x} ${p2.y}L${p3.x} ${p3.y}A${R_INNER} ${R_INNER} 0 ${large} 1 ${p4.x} ${p4.y}Z`,
      from: point(cusp, angular ? R_ANGLE : R_INNER),
      to: point(cusp, R_SIGNS),
      at: point(clockwise ? cusp - span / 2 : cusp + span / 2, clockwise ? (i % 2 ? 140 : 170) : 155),
    }
  })
})

/** A cusp by sign, the symbol as text and not as an emoji: `06 ♍ 58' 41"`. */
function cuspText(lng: number): string {
  const p = signDmsParts(lng)
  return `${p.deg} ${p.symbol}\uFE0E ${p.min}' ${p.sec}"`
}

const isSectors = computed(() => (currentSet.value?.cusps.length ?? 12) === 36)
const note = computed(() => {
  const set = currentSet.value
  if (!set) return ''
  return NOTES[set.system] ?? ''
})
</script>

<template>
  <div ref="root" class="house-dial fullscreen-view" :class="{ 'is-sectors': isSectors }">
    <FullscreenToggle :active="fullscreen.active.value" @toggle="fullscreen.toggle" />
    <svg v-if="currentSet" class="house-dial-chart" viewBox="0 0 680 560" role="img" :aria-label="`The houses of ${currentSet.name} on the zodiac`">
      <circle class="house-dial-ring" :cx="CX" :cy="CY" :r="R_OUTER" />
      <circle class="house-dial-ring" :cx="CX" :cy="CY" :r="R_SIGNS" />
      <g v-for="(sign, i) in signs" :key="sign.name">
        <line class="house-dial-ring" :x1="sign.from.x" :y1="sign.from.y" :x2="sign.to.x" :y2="sign.to.y" />
        <line v-for="(tick, k) in sign.ticks" :key="k" class="house-dial-ring is-tick" :x1="tick.from.x" :y1="tick.from.y" :x2="tick.to.x" :y2="tick.to.y" />
        <text class="house-dial-sign" :x="sign.at.x" :y="sign.at.y">
          <title>{{ sign.name }}</title>
          <tspan :class="signGlyphClass(i)">{{ sign.symbol }}&#xFE0E;</tspan>
        </text>
      </g>
      <g v-for="angle in angles" :key="angle.label" class="house-dial-angle">
        <line :x1="angle.from.x" :y1="angle.from.y" :x2="angle.to.x" :y2="angle.to.y" />
        <text :x="angle.at.x" :y="angle.at.y">{{ angle.label }}</text>
      </g>

      <g v-for="house in houses" :key="house.number" class="house-dial-house" :class="{ 'is-angular': house.angular, 'is-odd': house.odd }">
        <path class="house-dial-wedge" :d="house.path" />
        <line class="house-dial-cusp" :x1="house.from.x" :y1="house.from.y" :x2="house.to.x" :y2="house.to.y" />
        <text class="house-dial-number" :x="house.at.x" :y="house.at.y">{{ house.number }}</text>
      </g>
      <circle class="house-dial-ring" :cx="CX" :cy="CY" :r="R_INNER" />
      <text class="house-dial-name" :x="CX" :y="CY - 10">{{ shortHouseName(currentSet) }}</text>
      <text class="house-dial-count" :x="CX" :y="CY + 12">{{ isSectors ? '36 sectors, clockwise' : `${currentSet.cusps.length} houses` }}</text>
    </svg>

    <div class="house-dial-side">
    <p class="house-dial-note">
      {{ note }}
      <template v-if="currentSet?.fallback"> · not defined at this latitude: another system is shown in its place</template>
    </p>

    <div class="house-dial-systems buttons are-small">
      <b-button
        v-for="set in sets"
        :key="set.system"
        size="is-small"
        :type="set.system === current ? 'is-primary' : undefined"
        :title="set.name"
        :aria-pressed="set.system === current"
        @click="show(set.system)"
      >
        {{ shortHouseName(set) }}
      </b-button>
    </div>

    <ol v-if="currentSet" class="house-dial-cusps">
      <li v-for="(cusp, i) in currentSet.cusps" :key="i"><span class="house-dial-cusp-number">{{ i + 1 }}</span><GlyphText :text="cuspText(cusp)" /></li>
    </ol>
    </div>
  </div>
</template>
