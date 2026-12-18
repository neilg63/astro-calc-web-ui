<script setup lang="ts">
import { pakshaName, tithiDayName } from '../lib/lexicon'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ZODIAC_SIGNS, signDmsParts } from '../lib/degrees'
import { signGlyphClass } from '../lib/glyphs'
import GlyphText from './GlyphText.vue'
import { julToDateParts } from '../lib/julian-date'
import { round } from '../lib/format'
import UtcTime from './UtcTime.vue'
import DegreeValue from './DegreeValue.vue'
import FullscreenToggle from './FullscreenToggle.vue'
import { useFullscreen } from '../lib/fullscreen'
import type { GeoJson, MoonPhaseEntry, TithiEntry } from '../api/types'

/**
 * The Moon over a span of days, played as an animation: its lit disc, the Sun and the Moon
 * on a geocentric dial of the zodiac, the two in the sky of a place (azimuth against
 * altitude), and a line of the span with its phases, which can be dragged along.
 *
 * Everything is drawn from the API's answers: two timelines of the Sun and the Moon (ecliptic
 * and geocentric, horizontal and topocentric), read between their samples, and the phases
 * and tithis of the span.
 */
interface EclSample {
  jd: number
  lng: number
  lat: number
}
interface HorSample {
  jd: number
  azi: number
  alt: number
}
interface Series<T> {
  geo?: GeoJson
  bodies: { key: string; items: T[] }[]
}

const props = defineProps<{
  /** Geocentric ecliptic positions of the Sun (`su`) and the Moon (`mo`) at even steps. */
  ecl: Series<EclSample>
  /** Their topocentric azimuth and altitude over the same span, at even steps. */
  hor: Series<HorSample>
  phases: MoonPhaseEntry[]
  tithis: TithiEntry[]
  /** Whether the pane is on show: the animation rests while it is not. */
  active: boolean
}>()

/** The whole view can take the screen. */
const root = ref<HTMLElement | null>(null)
const fullscreen = useFullscreen(root)

const W = 680
/**
 * The three charts share one set of coordinates, 680 wide, each showing its own band of it:
 * the disc and the dial, the sky, and the line of the span.
 */
const BANDS = { face: '0 0 680 292', sky: '0 286 680 240', line: '0 538 680 82' }
/** The lit disc. */
const DISC = { x: 130, y: 120, r: 88 }
/** The dial: the zodiac between two rings, the Sun and the Moon inside. */
const DIAL = { x: 480, y: 140, outer: 120, inner: 98, sun: 84, moon: 64 }
/** The sky: azimuth 0 to 360 across, altitude -60 to +90 up. */
const SKY = { left: 40, right: 640, horizon: 424, perDegree: 1.25, top: 90, bottom: -60 }
/** The line of the span. */
const LINE = { left: 50, right: 630, y: 574 }
/** Hours of the Moon's path through the sky drawn behind it. */
const TRAIL_HOURS = 12
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI
const mod = (a: number, b: number) => ((a % b) + b) % b

function items<T>(series: Series<T>, key: string): T[] {
  return series.bodies.find((b) => b.key === key)?.items ?? []
}
const sunEcl = computed(() => items(props.ecl, 'su'))
const moonEcl = computed(() => items(props.ecl, 'mo'))
const sunHor = computed(() => items(props.hor, 'su'))
const moonHor = computed(() => items(props.hor, 'mo'))

/** The span on show: where both timelines have samples. */
const start = computed(() => Math.max(moonEcl.value[0]?.jd ?? 0, moonHor.value[0]?.jd ?? 0))
const end = computed(() => Math.min(moonEcl.value.at(-1)?.jd ?? 0, moonHor.value.at(-1)?.jd ?? 0))
const hours = computed(() => Math.max((end.value - start.value) * 24, 0))
const ready = computed(() => hours.value > 0 && sunEcl.value.length > 1 && sunHor.value.length > 1)

/** The two samples either side of a moment, and how far it is from the first to the second. */
function around<T extends { jd: number }>(list: T[], jd: number): { a: T; b: T; f: number } | null {
  if (list.length < 2) return null
  const step = list[1]!.jd - list[0]!.jd
  const place = Math.min(Math.max((jd - list[0]!.jd) / step, 0), list.length - 1)
  const i = Math.min(Math.floor(place), list.length - 2)
  return { a: list[i]!, b: list[i + 1]!, f: place - i }
}

function eclAt(list: EclSample[], jd: number): { lng: number; lat: number } {
  const s = around(list, jd)
  if (!s) return { lng: 0, lat: 0 }
  const turn = mod(s.b.lng - s.a.lng + 180, 360) - 180
  return { lng: mod(s.a.lng + turn * s.f, 360), lat: s.a.lat + (s.b.lat - s.a.lat) * s.f }
}

/** Between two places in the sky along the arc that joins them, which holds near the zenith too. */
function horAt(list: HorSample[], jd: number): { azi: number; alt: number } {
  const s = around(list, jd)
  if (!s) return { azi: 0, alt: 0 }
  // The API's horizontal azimuth counts from the south westwards: half a turn on, it is from north through east.
  const vector = (p: HorSample) => [Math.cos(rad(p.alt)) * Math.cos(rad(p.azi + 180)), Math.cos(rad(p.alt)) * Math.sin(rad(p.azi + 180)), Math.sin(rad(p.alt))]
  const [a, b] = [vector(s.a), vector(s.b)]
  const [x, y, z] = [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * s.f) as [number, number, number]
  return { azi: mod(deg(Math.atan2(y, x)), 360), alt: deg(Math.atan2(z, Math.hypot(x, y))) }
}

/** Hours from the start of the span to the moment on show. */
const hour = ref(0)
const jd = computed(() => start.value + hour.value / 24)

/** The Sun and the Moon at the moment on show. */
const now = computed(() => {
  const moon = eclAt(moonEcl.value, jd.value)
  const sun = eclAt(sunEcl.value, jd.value)
  const elongation = mod(moon.lng - sun.lng, 360)
  // The angle between them in the sky, which the Moon's latitude widens a little.
  const apart = deg(Math.acos(Math.cos(rad(moon.lat)) * Math.cos(rad(elongation))))
  return {
    moon,
    sun,
    elongation,
    /** The same angle, counted on round the circle while the Moon wanes. */
    phase: elongation < 180 ? apart : 360 - apart,
    illuminated: (1 - Math.cos(rad(apart))) / 2,
    moonSky: horAt(moonHor.value, jd.value),
    sunSky: horAt(sunHor.value, jd.value),
  }
})

function phaseName(e: number): string {
  if (e < 6 || e > 354) return 'New moon'
  if (e < 84) return 'Waxing crescent'
  if (e < 96) return 'First quarter'
  if (e < 174) return 'Waxing gibbous'
  if (e < 186) return 'Full moon'
  if (e < 264) return 'Waning gibbous'
  if (e < 276) return 'Last quarter'
  return 'Waning crescent'
}

/** The tithi in force at the moment on show. */
const tithi = computed(() => props.tithis.reduce<TithiEntry | null>((found, t) => (t.jd <= jd.value ? t : found), null))

/** From south of the equator the Moon is seen the other way up: its lit side is mirrored. */
const southern = computed(() => (props.hor.geo?.lat ?? 0) < 0)

/** The lit part of a disc at an angle of 0 (new) through 180 (full) to 360, as a path; empty when all dark. */
function lit(cx: number, cy: number, r: number, angle: number): string {
  if ((1 - Math.cos(rad(angle))) / 2 < 0.002) return ''
  const rx = Math.abs(Math.cos(rad(angle))) * r
  const waxing = angle < 180
  const bulge = waxing ? (angle < 90 ? 0 : 1) : angle < 270 ? 0 : 1
  return `M${cx} ${cy - r}A${r} ${r} 0 0 ${waxing ? 1 : 0} ${cx} ${cy + r}A${rx} ${r} 0 0 ${bulge} ${cx} ${cy - r}Z`
}
/** Turns a disc about its centre for a southern sky. */
function facing(cx: number): string | undefined {
  return southern.value ? `translate(${2 * cx} 0) scale(-1 1)` : undefined
}

/** A longitude on the dial: Aries on the left, increasing anticlockwise. */
function onDial(lng: number, r: number): { x: number; y: number } {
  const t = rad(180 + lng)
  return { x: DIAL.x + r * Math.cos(t), y: DIAL.y - r * Math.sin(t) }
}
const signs = ZODIAC_SIGNS.map((sign, i) => ({
  ...sign,
  from: onDial(i * 30, DIAL.inner),
  to: onDial(i * 30, DIAL.outer),
  at: onDial(i * 30 + 15, (DIAL.inner + DIAL.outer) / 2),
}))

const dial = computed(() => {
  const { sun, moon, elongation } = now.value
  const s = onDial(sun.lng, DIAL.sun)
  const m = onDial(moon.lng, DIAL.moon)
  const from = onDial(sun.lng, 30)
  const to = onDial(moon.lng, 30)
  // The half of the small Moon that faces the Sun.
  const towards = rad(180 + sun.lng)
  const r = 9
  const edge = (side: number) => `${m.x + r * Math.cos(towards + side)} ${m.y - r * Math.sin(towards + side)}`
  return {
    sun: s,
    moon: m,
    r,
    arc: `M${from.x} ${from.y}A30 30 0 ${elongation > 180 ? 1 : 0} 0 ${to.x} ${to.y}`,
    half: `M${edge(Math.PI / 2)}A${r} ${r} 0 0 0 ${edge(-Math.PI / 2)}Z`,
  }
})

const skyX = (azi: number) => SKY.left + (azi / 360) * (SKY.right - SKY.left)
const skyY = (alt: number) => SKY.horizon - alt * SKY.perDegree
const ALTITUDE_LINES = [-30, 30, 60]
const COMPASS = [
  ['N', 0],
  ['E', 90],
  ['S', 180],
  ['W', 270],
  ['N', 360],
] as [string, number][]

/** The Moon's path through the sky over the hours before, fading with age. */
const trail = computed(() => {
  const points: { azi: number; alt: number }[] = []
  for (let back = TRAIL_HOURS * 2; back >= 0; back--) {
    const at = jd.value - back / 48
    if (at >= start.value) points.push(horAt(moonHor.value, at))
  }
  const lines: { x1: number; y1: number; x2: number; y2: number; opacity: number }[] = []
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!]
    // No line across the chart where the path passes north, from one edge to the other.
    if (Math.abs(a.azi - b.azi) > 180 || Math.min(a.alt, b.alt) < SKY.bottom) continue
    lines.push({ x1: skyX(a.azi), y1: skyY(a.alt), x2: skyX(b.azi), y2: skyY(b.alt), opacity: (i / points.length) * 0.6 })
  }
  return lines
})

const lineX = (h: number) => LINE.left + (hours.value ? h / hours.value : 0) * (LINE.right - LINE.left)
const dayTicks = computed(() => {
  const ticks: number[] = []
  for (let d = 0; d * 24 <= hours.value; d += 5) ticks.push(lineX(d * 24))
  return ticks
})

function shortDate(at: number): string {
  const parts = julToDateParts(at)
  return parts ? `${parts.day} ${MONTHS[parts.month - 1]}` : ''
}
/** A longitude by sign to the degree, the symbol as text and not as an emoji: `16° ♐`. */
function signDegree(lng: number): string {
  const p = signDmsParts(lng)
  return `${p.deg}° ${p.symbol}︎`
}
function signMinutes(lng: number): string {
  const p = signDmsParts(lng)
  return `${p.deg}° ${p.symbol}︎ ${p.min}′`
}

/** The phases of the span, on its line. */
const events = computed(() =>
  props.phases
    .filter((p) => p.jd >= start.value && p.jd <= end.value)
    .map((p) => ({
      x: lineX((p.jd - start.value) * 24),
      // A new moon is drawn all dark, a full moon all lit.
      lit: lit(0, 0, 7, (p.phase - 1) * 90),
      date: shortDate(p.jd),
      lng: typeof p.lng === 'number' ? signDegree(p.lng) : '',
      label: phaseName((p.phase - 1) * 90),
    })),
)

const place = computed(() => {
  const geo = props.hor.geo
  if (!geo) return ''
  const part = (value: number, plus: string, minus: string) => `${Math.abs(value).toFixed(1)}°${value < 0 ? minus : plus}`
  return `${part(geo.lat, 'N', 'S')} ${part(geo.lng, 'E', 'W')}`
})

// Playing: hours of the span per second of the clock.
const speed = ref(12)
const speedLabel = computed(() => (speed.value < 24 ? `${speed.value} h / s` : `${(speed.value / 24).toFixed(1)} d / s`))
const playing = ref(typeof matchMedia !== 'function' || !matchMedia('(prefers-reduced-motion: reduce)').matches)
let frame = 0
let last: number | null = null

function tick(time: number) {
  if (last !== null && hours.value) {
    hour.value += ((time - last) / 1000) * speed.value
    if (hour.value > hours.value) hour.value = 0
  }
  last = time
  frame = requestAnimationFrame(tick)
}
watch(
  () => playing.value && props.active && ready.value,
  (run) => {
    cancelAnimationFrame(frame)
    last = null
    if (run) frame = requestAnimationFrame(tick)
  },
  { immediate: true },
)
// Another span starts from its beginning.
watch(start, () => (hour.value = 0))
onBeforeUnmount(() => cancelAnimationFrame(frame))

// The line of the span can be dragged along, which stops the playing.
const svg = ref<SVGSVGElement | null>(null)
let dragging = false
function seek(event: PointerEvent) {
  const box = svg.value?.getBoundingClientRect()
  if (!box) return
  const x = ((event.clientX - box.left) / box.width) * W
  hour.value = Math.max(0, Math.min(hours.value, ((x - LINE.left) / (LINE.right - LINE.left)) * hours.value))
}
function onDown(event: PointerEvent) {
  dragging = true
  playing.value = false
  svg.value?.setPointerCapture(event.pointerId)
  seek(event)
}
function onMove(event: PointerEvent) {
  if (dragging) seek(event)
}
function onKey(event: KeyboardEvent) {
  const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
  if (!step) return
  event.preventDefault()
  playing.value = false
  hour.value = Math.max(0, Math.min(hours.value, hour.value + step * (event.shiftKey ? 24 : 1)))
}
</script>

<template>
  <div v-if="ready" ref="root" class="moon-cycle fullscreen-view">

    <dl class="moon-cycle-readout">
      <div><dt>Time</dt><dd><UtcTime :value="jd" /></dd></div>
      <div><dt>Moon</dt><dd><DegreeValue :value="now.moon.lng" /></dd></div>
      <div><dt>Latitude</dt><dd>{{ round(now.moon.lat, 2) }}°</dd></div>
      <div v-if="tithi"><dt>Tithi</dt><dd>{{ tithi.num }} {{ pakshaName(tithi.paksha) }} {{ tithiDayName(tithi.num) }}</dd></div>
      <div><dt>Altitude</dt><dd>{{ round(now.moonSky.alt, 1) }}° ({{ now.moonSky.alt > 0 ? 'up' : 'set' }})</dd></div>
      <div><dt>Azimuth</dt><dd>{{ round(now.moonSky.azi, 1) }}° from N</dd></div>
    </dl>

    <div class="moon-cycle-panes">
    <svg class="moon-cycle-chart is-face" :viewBox="BANDS.face" role="img" aria-label="The Moon's lit disc, and the Sun and the Moon on the zodiac around the Earth">
      <!-- The lit disc -->
      <g :transform="facing(DISC.x)">
        <circle class="moon-cycle-dark" :cx="DISC.x" :cy="DISC.y" :r="DISC.r" />
        <path class="moon-cycle-lit" :d="lit(DISC.x, DISC.y, DISC.r, now.phase)" />
      </g>
      <text class="moon-cycle-illuminated" :x="DISC.x" :y="DISC.y + 108">{{ (now.illuminated * 100).toFixed(1) }}% illuminated</text>
      <text class="moon-cycle-label" :x="DISC.x" :y="DISC.y + 128">{{ phaseName(now.elongation) }}</text>

      <!-- The dial -->
      <circle class="moon-cycle-ring" :cx="DIAL.x" :cy="DIAL.y" :r="DIAL.outer" />
      <circle class="moon-cycle-ring" :cx="DIAL.x" :cy="DIAL.y" :r="DIAL.inner" />
      <circle class="moon-cycle-ring is-orbit" :cx="DIAL.x" :cy="DIAL.y" :r="DIAL.moon" />
      <g v-for="(sign, i) in signs" :key="sign.name">
        <line class="moon-cycle-ring" :x1="sign.from.x" :y1="sign.from.y" :x2="sign.to.x" :y2="sign.to.y" />
        <text class="moon-cycle-sign" :x="sign.at.x" :y="sign.at.y">
          <title>{{ sign.name }}</title>
          <tspan :class="signGlyphClass(i)">{{ sign.symbol }}&#xFE0E;</tspan>
        </text>
      </g>
      <line class="moon-cycle-to-sun" :x1="DIAL.x" :y1="DIAL.y" :x2="dial.sun.x" :y2="dial.sun.y" />
      <line class="moon-cycle-to-moon" :x1="DIAL.x" :y1="DIAL.y" :x2="dial.moon.x" :y2="dial.moon.y" />
      <path class="moon-cycle-elongation" :d="dial.arc" />
      <circle class="moon-cycle-earth" :cx="DIAL.x" :cy="DIAL.y" r="7" />
      <text class="moon-cycle-label is-small" :x="DIAL.x" :y="DIAL.y + 18">Earth</text>
      <circle class="moon-cycle-sun" :cx="dial.sun.x" :cy="dial.sun.y" r="8" />
      <circle class="moon-cycle-dark" :cx="dial.moon.x" :cy="dial.moon.y" :r="dial.r" />
      <path class="moon-cycle-lit" :d="dial.half" />
      <text class="moon-cycle-label is-small" :x="DIAL.x" :y="DIAL.y + DIAL.outer + 16">
        Elongation {{ now.elongation.toFixed(1) }}° (orange arc) · Sun <GlyphText svg :text="signMinutes(now.sun.lng)" />
      </text>

    </svg>

    <svg class="moon-cycle-chart is-sky" :viewBox="BANDS.sky" role="img" :aria-label="`The Sun and the Moon in the sky at ${place}`">
      <text class="moon-cycle-label" :x="W / 2" :y="skyY(SKY.top) - 12">Sky at {{ place }}: azimuth from north against altitude (topocentric)</text>
      <rect class="moon-cycle-ground" :x="SKY.left" :y="skyY(0)" :width="SKY.right - SKY.left" :height="skyY(SKY.bottom) - skyY(0)" />
      <g v-for="alt in ALTITUDE_LINES" :key="alt">
        <line class="moon-cycle-altitude" :x1="SKY.left" :x2="SKY.right" :y1="skyY(alt)" :y2="skyY(alt)" />
        <text class="moon-cycle-label is-small is-end" :x="SKY.left - 6" :y="skyY(alt)">{{ alt > 0 ? '+' : '' }}{{ alt }}°</text>
      </g>
      <line class="moon-cycle-horizon" :x1="SKY.left" :x2="SKY.right" :y1="skyY(0)" :y2="skyY(0)" />
      <text class="moon-cycle-label is-small is-end" :x="SKY.left - 6" :y="skyY(0)">0°</text>
      <text v-for="[name, azi] in COMPASS" :key="azi" class="moon-cycle-compass" :x="skyX(azi)" :y="skyY(SKY.bottom) + 12">{{ name }}</text>
      <line v-for="(l, i) in trail" :key="i" class="moon-cycle-trail" :x1="l.x1" :y1="l.y1" :x2="l.x2" :y2="l.y2" :opacity="l.opacity" />
      <circle v-if="now.sunSky.alt > SKY.bottom" class="moon-cycle-sun" :class="{ 'is-down': now.sunSky.alt < 0 }" :cx="skyX(now.sunSky.azi)" :cy="skyY(now.sunSky.alt)" r="7" />
      <g v-if="now.moonSky.alt > SKY.bottom" :transform="facing(skyX(now.moonSky.azi))">
        <circle class="moon-cycle-dark" :cx="skyX(now.moonSky.azi)" :cy="skyY(now.moonSky.alt)" r="9" />
        <path class="moon-cycle-lit" :d="lit(skyX(now.moonSky.azi), skyY(now.moonSky.alt), 9, now.phase)" />
      </g>

    </svg>

    <svg
      ref="svg"
      class="moon-cycle-chart is-line"
      :viewBox="BANDS.line"
      role="img"
      :aria-label="`The ${Math.round(hours / 24)} days of the span, with the Moon's phases`"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="dragging = false"
      @pointercancel="dragging = false"
    >
      <line class="moon-cycle-line" :x1="LINE.left" :x2="LINE.right" :y1="LINE.y" :y2="LINE.y" />
      <line v-for="x in dayTicks" :key="x" class="moon-cycle-ring" :x1="x" :x2="x" :y1="LINE.y - 4" :y2="LINE.y + 4" />
      <g v-for="event in events" :key="event.x">
        <g :transform="`translate(${event.x} ${LINE.y - 22})`">
          <title>{{ event.label }}</title>
          <circle class="moon-cycle-dark" r="7" />
          <path class="moon-cycle-lit" :d="event.lit" />
        </g>
        <text class="moon-cycle-label is-small" :x="event.x" :y="LINE.y + 16">{{ event.date }}</text>
        <text class="moon-cycle-label is-small" :x="event.x" :y="LINE.y + 30"><GlyphText svg :text="event.lng" /></text>
      </g>
      <line class="moon-cycle-line is-played" :x1="LINE.left" :x2="lineX(hour)" :y1="LINE.y" :y2="LINE.y" />
      <circle
        class="moon-cycle-handle"
        :cx="lineX(hour)"
        :cy="LINE.y"
        r="7"
        tabindex="0"
        role="slider"
        aria-label="Moment shown"
        :aria-valuemin="0"
        :aria-valuemax="Math.round(hours)"
        :aria-valuenow="Math.round(hour)"
        :aria-valuetext="shortDate(jd)"
        @keydown="onKey"
      />
    </svg>
    </div>
    <div class="moon-cycle-controls">
      <b-button size="is-small" :icon-left="playing ? 'pause' : 'play'" @click="playing = !playing">{{ playing ? 'Pause' : 'Play' }}</b-button>
      <label class="moon-cycle-speed">
        Speed
        <input v-model.number="speed" type="range" min="1" max="72" aria-label="Hours of the span played each second" />
        <span class="moon-cycle-speed-value">{{ speedLabel }}</span>
      </label>
      <FullscreenToggle :active="fullscreen.active.value" @toggle="fullscreen.toggle" />
    </div>
  </div>
</template>
