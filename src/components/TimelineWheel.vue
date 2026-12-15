<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { bodySymbol } from '../lib/bodies'
import { bodyGlyphClass, signGlyphClass } from '../lib/glyphs'
import { ZODIAC_SIGNS, formatFullDms, formatSignDms } from '../lib/degrees'
import UtcTime from './UtcTime.vue'
import FullscreenToggle from './FullscreenToggle.vue'
import { useFullscreen } from '../lib/fullscreen'
import { wheelPoint } from '../lib/wheel'

/**
 * A zodiac wheel that plays a timeline: the bodies move round the ecliptic as the series
 * advances, with the aspects between them redrawn at every step.
 *
 * The zodiac is fixed, 0° Aries on the left and longitude increasing anticlockwise, as on a
 * chart whose ascendant is 0° Aries. There are no houses: a timeline has no single ascendant.
 */
const props = defineProps<{
  /** The series of each body, all sampled at the same moments. */
  bodies: { key: string; items: { jd: number; lng: number; lng_speed: number }[] }[]
  /** Display name of a body, for tooltips. */
  nameOf: (key: string) => string
  /** False away from the Earth: longitudes are then labelled round the whole circle, not by sign. */
  terrestrial?: boolean
  /** The reference time, as a Julian Day: where the wheel opens, and where its Reference button returns. */
  moment?: number | null
  /** Plays each new series by itself, once; false while the wheel is out of sight, to wait until it is seen. */
  autoplay?: boolean
}>()

const root = ref<HTMLElement | null>(null)
const fullscreen = useFullscreen(root)

/** Whether the controls under the wheel are wholly in view: in full screen the ones in the corner are then not needed. */
const controls = ref<HTMLElement | null>(null)
const controlsInView = ref(false)
let observer: IntersectionObserver | null = null
onMounted(() => {
  observer = new IntersectionObserver((entries) => (controlsInView.value = entries[entries.length - 1]!.intersectionRatio >= 0.99), { threshold: [0, 0.99] })
  observer.observe(controls.value!)
})
onBeforeUnmount(() => observer?.disconnect())

// The reference drawing's proportions: a 680 × 600 canvas with the wheel centred on it, of which the empty top and bottom are cut off.
const CX = 340
const CY = 300
const R_OUTER = 250
const R_SIGNS = 214
/** Two tracks, with a ring between them: the planets and points outside, the Sun and the Moon inside. */
const R_PLANETS = { glyph: 194, degree: 170 }
const R_DIVIDER = 152
const R_LIGHTS = { glyph: 140, degree: 118 }
const R_ASPECTS = 98

function track(key: string) {
  return key === 'su' || key === 'mo' ? R_LIGHTS : R_PLANETS
}

/** Seconds a whole series takes to play at normal speed. */
const PLAY_SECONDS = 24

const SOFT = [
  { angle: 60, orb: 4 },
  { angle: 120, orb: 6 },
]
const HARD = [
  { angle: 90, orb: 6 },
  { angle: 180, orb: 6 },
]

/** Where a longitude falls at a radius: 0° on the left, increasing anticlockwise. */
function point(lng: number, r: number): { x: number; y: number } {
  return wheelPoint(lng, r, CX, CY)
}

/** `b − a` the short way round, −180 to 180. */
function arc(a: number, b: number): number {
  return ((((b - a) % 360) + 540) % 360) - 180
}

const steps = computed(() => props.bodies.reduce((n, b) => Math.max(n, b.items.length), 0))

/** Position in the series: a whole number is a sample, a fraction lies between two. */
const position = ref(0)
const playing = ref(false)
const speed = ref(1)
let frame = 0
let last = 0

function tick(now: number) {
  const end = steps.value - 1
  position.value = Math.min(end, position.value + ((now - last) / 1000 / PLAY_SECONDS) * end * speed.value)
  last = now
  if (position.value >= end) {
    playing.value = false
    return
  }
  frame = requestAnimationFrame(tick)
}

function pause() {
  playing.value = false
  cancelAnimationFrame(frame)
}

function toggle() {
  if (playing.value) return pause()
  if (steps.value < 2) return
  // Playing from the end starts again.
  if (position.value >= steps.value - 1) position.value = 0
  playing.value = true
  last = performance.now()
  frame = requestAnimationFrame(tick)
}

const playIcon = computed(() => (playing.value ? 'pause' : 'play'))
const playLabel = computed(() => (playing.value ? 'Pause' : position.value >= steps.value - 1 && steps.value > 1 ? 'Replay' : 'Play'))

/** Dragging the slider takes over from the animation. */
function seek(value: number) {
  pause()
  position.value = value
}

/** Where the reference time falls in the series, as a position; null when it is outside it. */
const reference = computed(() => {
  const items = props.bodies[0]?.items ?? []
  const m = props.moment
  if (typeof m !== 'number' || items.length < 2 || m < items[0]!.jd || m > items[items.length - 1]!.jd) return null
  let i = 0
  while (i + 2 < items.length && items[i + 1]!.jd <= m) i++
  return i + (m - items[i]!.jd) / (items[i + 1]!.jd - items[i]!.jd)
})

function toReference() {
  pause()
  position.value = reference.value ?? 0
}

// A new result opens at the reference time, or at its first moment without one.
let unplayed = false
watch(
  () => props.bodies,
  () => {
    toReference()
    unplayed = true
  },
  { immediate: true },
)
// It then plays, where that is asked for. The motion is slow and the pause button is in view.
watch(
  () => [props.bodies, props.autoplay],
  () => {
    if (!props.autoplay || !unplayed) return
    unplayed = false
    if (!playing.value) toggle()
  },
  { immediate: true },
)
onBeforeUnmount(pause)

interface Placed {
  key: string
  lng: number
  retrograde: boolean
}

/**
 * The bodies in the order they are drawn, the slowest over the whole series first: each stays
 * at its own longitude, and where two meet the faster slides over the slower.
 */
const drawn = computed(() => {
  const pace = (b: (typeof props.bodies)[number]) => b.items.reduce((sum, item) => sum + Math.abs(item.lng_speed), 0) / Math.max(b.items.length, 1)
  return props.bodies.map((body) => ({ body, pace: pace(body) })).sort((p, q) => p.pace - q.pace).map(({ body }) => body)
})

/** Every body at the present position, between samples by the short way round. */
const placed = computed<Placed[]>(() => {
  const i = Math.min(Math.floor(position.value), Math.max(steps.value - 2, 0))
  const f = position.value - i
  const list: Placed[] = []
  for (const body of drawn.value) {
    const a = body.items[i]
    if (!a) continue
    const b = body.items[i + 1] ?? a
    const lng = (((a.lng + arc(a.lng, b.lng) * f) % 360) + 360) % 360
    list.push({ key: body.key, lng, retrograde: (f < 0.5 ? a : b).lng_speed < 0 })
  }
  return list
})

/** The moment shown, as a Julian Day. */
const jd = computed(() => {
  const items = props.bodies[0]?.items ?? []
  const i = Math.min(Math.floor(position.value), Math.max(items.length - 2, 0))
  const a = items[i]
  const b = items[i + 1] ?? a
  return a && b ? a.jd + (b.jd - a.jd) * (position.value - i) : null
})

/** The aspects in force between the bodies shown. */
const aspects = computed(() => {
  const lines: { id: string; kind: 'soft' | 'hard'; x1: number; y1: number; x2: number; y2: number }[] = []
  const list = placed.value
  for (let a = 0; a < list.length; a++) {
    for (let b = a + 1; b < list.length; b++) {
      const p = list[a]!
      const q = list[b]!
      const apart = Math.abs(arc(p.lng, q.lng))
      const kind = SOFT.some((s) => Math.abs(apart - s.angle) <= s.orb) ? 'soft' : HARD.some((s) => Math.abs(apart - s.angle) <= s.orb) ? 'hard' : null
      if (!kind) continue
      const from = point(p.lng, R_ASPECTS)
      const to = point(q.lng, R_ASPECTS)
      lines.push({ id: `${p.key}-${q.key}`, kind, x1: from.x, y1: from.y, x2: to.x, y2: to.y })
    }
  }
  return lines
})

/** The fixed ring: sign boundaries, their symbols and a tick every five degrees. */
const signs = ZODIAC_SIGNS.map((sign, i) => ({
  ...sign,
  start: i * 30,
  from: point(i * 30, R_SIGNS),
  to: point(i * 30, R_OUTER),
  at: point(i * 30 + 15, (R_SIGNS + R_OUTER) / 2),
}))
const ticks = Array.from({ length: 72 }, (_, i) => i * 5)
  .filter((deg) => deg % 30 !== 0)
  .map((deg) => ({ deg, from: point(deg, R_SIGNS), to: point(deg, R_SIGNS - (deg % 10 === 0 ? 7 : 4)) }))

function degreeLabel(lng: number): string {
  return props.terrestrial === false ? `${Math.floor(lng)}°` : `${Math.floor(lng % 30)}°`
}

function title(p: Placed): string {
  return `${props.nameOf(p.key)}: ${props.terrestrial === false ? formatFullDms(p.lng) : formatSignDms(p.lng)}${p.retrograde ? ' ℞ retrograde' : ''}`
}
</script>

<template>
  <div ref="root" class="timeline-wheel fullscreen-view">
    <!-- The controls under the wheel can be out of sight. -->
    <div v-if="!(fullscreen.active.value && controlsInView)" class="timeline-wheel-corner">
      <b-button class="timeline-wheel-corner-play" type="is-primary" :icon-left="playIcon" :aria-label="playLabel" :title="playLabel" :disabled="steps < 2" @click="toggle" />
      <span v-if="jd !== null" class="timeline-wheel-corner-moment"><UtcTime :value="jd" /></span>
    </div>
    <svg class="timeline-wheel-chart" viewBox="0 42 680 516" role="img" aria-label="The bodies on the zodiac at the moment shown">
      <circle class="timeline-wheel-ring is-strong" :cx="CX" :cy="CY" :r="R_OUTER" />
      <circle class="timeline-wheel-ring is-strong" :cx="CX" :cy="CY" :r="R_SIGNS" />
      <circle class="timeline-wheel-ring" :cx="CX" :cy="CY" :r="R_DIVIDER" />
      <circle class="timeline-wheel-ring is-strong" :cx="CX" :cy="CY" :r="R_ASPECTS" />

      <g class="timeline-wheel-signs">
        <template v-for="(sign, i) in signs" :key="sign.name">
          <line class="timeline-wheel-ring is-strong" :x1="sign.from.x" :y1="sign.from.y" :x2="sign.to.x" :y2="sign.to.y" />
          <text class="timeline-wheel-sign" :x="sign.at.x" :y="sign.at.y">
            <title>{{ sign.name }}: {{ sign.start }}° to {{ sign.start + 30 }}°</title>
            <template v-if="terrestrial === false">{{ sign.start }}°</template><tspan v-else :class="signGlyphClass(i)">{{ sign.symbol }}&#xFE0E;</tspan>
          </text>
        </template>
        <line v-for="tick in ticks" :key="tick.deg" class="timeline-wheel-ring" :x1="tick.from.x" :y1="tick.from.y" :x2="tick.to.x" :y2="tick.to.y" />
      </g>

      <g class="timeline-wheel-aspects">
        <line v-for="line in aspects" :key="line.id" :class="`timeline-wheel-aspect is-${line.kind}`" :x1="line.x1" :y1="line.y1" :x2="line.x2" :y2="line.y2" />
      </g>

      <g v-for="p in placed" :key="p.key" class="timeline-wheel-body" :class="[`body-${p.key}`, { 'is-retrograde': p.retrograde }]">
        <title>{{ title(p) }}</title>
        <line class="timeline-wheel-mark" :x1="point(p.lng, R_SIGNS).x" :y1="point(p.lng, R_SIGNS).y" :x2="point(p.lng, R_SIGNS - 7).x" :y2="point(p.lng, R_SIGNS - 7).y" />
        <text class="timeline-wheel-glyph" :x="point(p.lng, track(p.key).glyph).x" :y="point(p.lng, track(p.key).glyph).y"><tspan v-if="bodySymbol(p.key)" :class="bodyGlyphClass(p.key)">{{ bodySymbol(p.key) }}</tspan><template v-else>{{ p.key }}</template></text>
        <text class="timeline-wheel-degree" :x="point(p.lng, track(p.key).degree).x" :y="point(p.lng, track(p.key).degree).y">{{ degreeLabel(p.lng) }}{{ p.retrograde ? '℞' : '' }}</text>
        <circle class="timeline-wheel-dot" :cx="point(p.lng, R_ASPECTS).x" :cy="point(p.lng, R_ASPECTS).y" r="2.5" />
      </g>
    </svg>
    <div ref="controls" class="timeline-wheel-controls">
      <b-button size="is-small" type="is-primary" :icon-left="playIcon" :disabled="steps < 2" @click="toggle">
        {{ playLabel }}
      </b-button>
      <b-field class="timeline-wheel-speed" label="Speed" label-position="on-border">
        <b-select v-model="speed" size="is-small">
          <option :value="0.25">¼×</option>
          <option :value="0.5">½×</option>
          <option :value="1">1×</option>
          <option :value="2">2×</option>
          <option :value="4">4×</option>
        </b-select>
      </b-field>
      <b-tooltip v-if="reference !== null" label="Back to the reference time" position="is-bottom">
        <b-button size="is-small" icon-left="target" aria-label="Back to the reference time" :disabled="position === reference" @click="toReference" />
      </b-tooltip>
      <input
        class="timeline-wheel-slider"
        type="range"
        min="0"
        :max="Math.max(steps - 1, 0)"
        step="0.01"
        :value="position"
        aria-label="Position in the timeline"
        @input="seek(Number(($event.target as HTMLInputElement).value))"
      />
      <span class="timeline-wheel-moment"><UtcTime v-if="jd !== null" :value="jd" /></span>
      <FullscreenToggle :active="fullscreen.active.value" @toggle="fullscreen.toggle" />
    </div>

    <p class="timeline-wheel-legend">
      <span class="timeline-wheel-key is-soft">Trine / sextile (soft)</span>
      <span class="timeline-wheel-key is-hard">Square / opposition (hard)</span>
    </p>
  </div>
</template>
