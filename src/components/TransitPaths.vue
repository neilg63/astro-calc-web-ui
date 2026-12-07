<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { julToDateParts } from '../lib/julian-date'
import { useTimeBasis } from '../lib/timeBasis'
import { useDateFormat } from '../lib/dateFormat'
import { useReferenceStore } from '../stores/reference'
import { useFullscreen } from '../lib/fullscreen'
import FullscreenToggle from './FullscreenToggle.vue'
import UtcTime from './UtcTime.vue'
import DegreeValue from './DegreeValue.vue'
import type { GeoJson, Moment } from '../api/types'

/**
 * The paths of bodies over a place, played through the two days or so of `/rise-set-events`:
 * each body in the sky (azimuth against altitude) with its risings, settings and meridian
 * transits marked, a card for each saying which period it is in and how far through, and a
 * lane for each along the span, which can be dragged along.
 *
 * Everything is drawn from the API's events, read between two of them where the moment
 * falls between.
 */
export interface TransitEvent {
  jd: number
  /** `rise`, `mc`, `set` or `ic` for the event itself; `<event>_progress` for a step after it. */
  type: string
  progress: number
  alt: number
  /** From north through east. */
  azi: number
  lng?: number
  lat?: number
  /** The Moon, when the Sun was asked for too: the phase in force and the minutes since it began. */
  phase?: number
  phase_minutes?: number
}
export interface TransitEventsResult {
  geo: GeoJson
  start_date: Moment
  end_date: Moment
  bodies: { key: string; events: TransitEvent[] }[]
}

const props = defineProps<{
  result: TransitEventsResult
  /** Whether the pane is on show: the animation rests while it is not. */
  active: boolean
}>()

const reference = useReferenceStore()
const basis = useTimeBasis()
const dates = useDateFormat()
const root = ref<HTMLElement | null>(null)
const fullscreen = useFullscreen(root)

const W = 680
/** The sky: azimuth 0 to 360 across, altitude -70 to +90 up. */
const SKY = { left: 40, right: 640, top: 42, perDegree: 1.5, highest: 90, lowest: -70, height: 312 }
/** The lanes of the span, one for each body. */
const LANES = { left: 60, right: 640, first: 64, gap: 48, half: 9 }
/** Colours of the bodies, as `r,g,b`. */
const COLOURS: Record<string, string> = { su: '239,159,39', mo: '127,119,221' }
const OTHER_COLOURS = ['29,158,117', '216,90,48', '55,138,221', '153,53,86']
/** How strongly each period is shaded in a lane. */
const SHADE: Record<string, number> = { rise: 0.45, mc: 0.75, set: 0.24, ic: 0.18 }
/** Hours either side of the moment that a body's path and its events are drawn in the sky. */
const PATH_HOURS = 12
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const rad = (deg: number) => (deg * Math.PI) / 180
const deg = (r: number) => (r * 180) / Math.PI
const mod = (a: number, b: number) => ((a % b) + b) % b

const start = computed(() => props.result.start_date.jd)
const end = computed(() => props.result.end_date.jd)
const span = computed(() => Math.max(end.value - start.value, 0))

/** The bodies that have events, each with its name, its colour and its events proper. */
const bodies = computed(() =>
  props.result.bodies
    .filter((b) => b.events.length > 1)
    .map((b, i) => ({
      key: b.key,
      name: reference.bodies.find((r) => r.key === b.key)?.name ?? b.key,
      colour: COLOURS[b.key] ?? OTHER_COLOURS[i % OTHER_COLOURS.length]!,
      items: b.events,
      events: b.events.filter((e) => !e.type.endsWith('_progress')),
      laneY: LANES.first + i * LANES.gap,
      /** The first body's labels go above its lane and its points; the others' go below. */
      above: i === 0,
    })),
)
const ready = computed(() => span.value > 0 && bodies.value.length > 0)
const lanesHeight = computed(() => LANES.first + (Math.max(bodies.value.length, 1) - 1) * LANES.gap + 78)

/** The moment on show, as a Julian Day. */
const jd = ref(0)
watch(
  start,
  (at) => {
    jd.value = at
  },
  { immediate: true },
)

/** Seconds added to UTC for the clock times on show. */
const shift = computed(() => (basis.mode.value === 'local' ? (basis.offset.value ?? 0) : 0))
const zone = computed(() => (basis.mode.value === 'local' ? basis.offsetLabel.value : 'UTC'))
const two = (n: number) => String(n).padStart(2, '0')
function hourMinute(at: number): string {
  const parts = julToDateParts(at, shift.value)
  return parts ? `${two(parts.hours)}:${two(parts.minutes)}` : ''
}
/** A clock time in running text: local times in the form of the settings, UTC ones as `hh:mm`. */
const clockText = (at: number) => (basis.mode.value === 'local' ? dates.time(at, shift.value, false) : hourMinute(at))
/** The count of days to the day a moment falls in, in the times on show: a Julian Day number. */
const dayNumber = (at: number) => Math.floor(at + 0.5 + shift.value / 86_400)
function dayLabel(at: number): string {
  const parts = julToDateParts(at, shift.value)
  // Julian Day number 0 was a Monday.
  return parts ? `${DAYS[(dayNumber(at) + 1) % 7]} ${parts.day} ${MONTHS[parts.month - 1]}` : ''
}

/** The two items either side of a moment and how far it is from the first to the second. */
function around(items: TransitEvent[], at: number): { a: TransitEvent; b: TransitEvent; f: number } | null {
  if (items.length < 2) return null
  let i = items.findIndex((e) => e.jd > at) - 1
  if (i === -2) i = items.length - 2
  i = Math.min(Math.max(i, 0), items.length - 2)
  const [a, b] = [items[i]!, items[i + 1]!]
  return { a, b, f: Math.min(Math.max((at - a.jd) / (b.jd - a.jd || 1), 0), 1) }
}

/** A body's place at a moment: in the sky along the arc between two items, and in the zodiac. */
function placeAt(items: TransitEvent[], at: number) {
  const s = around(items, at)
  if (!s) return null
  const vector = (p: TransitEvent) => [Math.cos(rad(p.alt)) * Math.cos(rad(p.azi)), Math.cos(rad(p.alt)) * Math.sin(rad(p.azi)), Math.sin(rad(p.alt))]
  const [a, b] = [vector(s.a), vector(s.b)]
  const [x, y, z] = [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * s.f) as [number, number, number]
  const between = (from?: number, to?: number) => (typeof from === 'number' && typeof to === 'number' ? from + (to - from) * s.f : null)
  const turn = typeof s.a.lng === 'number' && typeof s.b.lng === 'number' ? mod(s.b.lng - s.a.lng + 180, 360) - 180 : null
  return {
    azi: mod(deg(Math.atan2(y, x)), 360),
    alt: deg(Math.atan2(z, Math.hypot(x, y))),
    lng: turn === null ? null : mod(s.a.lng! + turn * s.f, 360),
    lat: between(s.a.lat, s.b.lat),
    phase: s.a.phase ?? null,
    phaseMinutes: typeof s.a.phase_minutes === 'number' ? s.a.phase_minutes + (at - s.a.jd) * 1440 : null,
  }
}

const sun = computed(() => bodies.value.find((b) => b.key === 'su') ?? null)

/** Each body at the moment on show: where it is, and the period it is in. */
const states = computed(() =>
  bodies.value.map((body) => {
    const place = placeAt(body.items, jd.value)
    const opened = body.events.reduce<TransitEvent | null>((found, e) => (e.jd <= jd.value ? e : found), null) ?? body.events[0] ?? null
    const next = body.events.find((e) => e.jd > jd.value) ?? null
    let period: { type: string; progress: number; next: TransitEvent } | null = null
    if (opened && next) {
      period = { type: opened.type, progress: Math.min(Math.max((jd.value - opened.jd) / (next.jd - opened.jd), 0), 1), next }
    }
    // How much of the Moon is lit follows from how far it is from the Sun in the sky.
    let lit: number | null = null
    let angle: number | null = null
    const sunPlace = sun.value && body.key === 'mo' ? placeAt(sun.value.items, jd.value) : null
    if (place && sunPlace && place.lng !== null && sunPlace.lng !== null) {
      const elongation = mod(place.lng - sunPlace.lng, 360)
      const apart = deg(Math.acos(Math.cos(rad(place.lat ?? 0)) * Math.cos(rad(elongation))))
      lit = (1 - Math.cos(rad(apart))) / 2
      angle = elongation < 180 ? apart : 360 - apart
    }
    return { body, place, period, lit, angle }
  }),
)

/** A count of minutes as hours and minutes, with the days before them once there are any: `18h 55m`, `4d 5h 52m`. */
function elapsed(minutes: number): string {
  const whole = Math.max(Math.round(minutes), 0)
  const days = Math.floor(whole / 1440)
  return `${days ? `${days}d ` : ''}${Math.floor((whole % 1440) / 60)}h ${whole % 60}m`
}

const skyX = (azi: number) => SKY.left + (azi / 360) * (SKY.right - SKY.left)
const skyY = (alt: number) => SKY.top + (SKY.highest - Math.max(alt, SKY.lowest)) * SKY.perDegree
const ALTITUDE_LINES = [-60, -30, 30, 60]
const COMPASS = [
  ['N', 0],
  ['E', 90],
  ['S', 180],
  ['W', 270],
  ['N', 360],
] as [string, number][]

/** The daylight in the sky: full with the Sun up, fading through twilight to none at -18°. */
const daylight = computed(() => {
  const alt = states.value.find((s) => s.body.key === 'su')?.place?.alt
  if (typeof alt !== 'number') return 0
  return alt > 0 ? 0.16 : alt > -18 ? (0.16 * (alt + 18)) / 18 : 0
})

/** Each body's path through the sky over the hours either side of the moment, in unbroken runs. */
const paths = computed(() =>
  bodies.value.map((body) => {
    const runs: string[][] = [[]]
    let before: number | null = null
    for (const item of body.items) {
      if (Math.abs(item.jd - jd.value) > PATH_HOURS / 24) continue
      // No line across the chart where the path passes north, from one edge to the other.
      if (before !== null && Math.abs(item.azi - before) > 180) runs.push([])
      runs[runs.length - 1]!.push(`${skyX(item.azi).toFixed(1)},${skyY(item.alt).toFixed(1)}`)
      before = item.azi
    }
    return { key: body.key, colour: body.colour, runs: runs.filter((run) => run.length > 1).map((run) => run.join(' ')) }
  }),
)

/** A lit disc at an angle of 0 (new) through 180 (full) to 360: the lit part as a path. */
function litPath(cx: number, cy: number, r: number, angle: number): string {
  if ((1 - Math.cos(rad(angle))) / 2 < 0.002) return ''
  const rx = Math.abs(Math.cos(rad(angle))) * r
  const waxing = angle < 180
  const bulge = waxing ? (angle < 90 ? 0 : 1) : angle < 270 ? 0 : 1
  return `M${cx} ${cy - r}A${r} ${r} 0 0 ${waxing ? 1 : 0} ${cx} ${cy + r}A${rx} ${r} 0 0 ${bulge} ${cx} ${cy - r}Z`
}

interface Box {
  left: number
  right: number
  top: number
  bottom: number
}
const clash = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/**
 * The events near the moment as points in the sky, each named. A name goes above its point
 * for the first body and below for the others, and moves further off, or to the other side,
 * where it would lie over one already placed.
 */
const skyEvents = computed(() => {
  const placed: Box[] = []
  const out: { key: string; colour: string; x: number; y: number; label: string; labelX: number; labelY: number }[] = []
  for (const body of bodies.value) {
    for (const event of body.events) {
      if (Math.abs(event.jd - jd.value) > (PATH_HOURS + 1) / 24) continue
      const [x, y] = [skyX(event.azi), skyY(event.alt)]
      const half = event.type.length * 3.4 + 2
      const labelX = Math.min(Math.max(x, SKY.left + half), SKY.right - half)
      const first = body.above ? -12 : 12
      let labelY = y + first
      for (const offset of [first, -first, 2 * first, -2 * first, 3 * first, -3 * first]) {
        const box = { left: labelX - half, right: labelX + half, top: y + offset - 7, bottom: y + offset + 7 }
        if (box.top < SKY.top || box.bottom > skyY(SKY.lowest) - 1 || placed.some((other) => clash(box, other))) continue
        labelY = y + offset
        placed.push(box)
        break
      }
      out.push({ key: `${body.key}-${event.jd}`, colour: body.colour, x, y, label: event.type, labelX, labelY })
    }
  }
  return out
})

const laneX = (at: number) => LANES.left + (span.value ? (at - start.value) / span.value : 0) * (LANES.right - LANES.left)

/**
 * The lanes: each period shaded (in the body's colour from rising to setting, grey from
 * setting to rising), a tick at each event with its name and time. The names stand on two
 * rows where events come too close together for one.
 */
const lanes = computed(() =>
  bodies.value.map((body) => {
    const periods = body.events.slice(0, -1).flatMap((event, i) => {
      const [from, to] = [Math.max(event.jd, start.value), Math.min(body.events[i + 1]!.jd, end.value)]
      if (to <= from) return []
      const up = event.type === 'rise' || event.type === 'mc'
      return [{ key: event.jd, x: laneX(from), width: laneX(to) - laneX(from), fill: `rgba(${up ? body.colour : '136,135,128'},${SHADE[event.type] ?? 0.2})` }]
    })
    const rows = [-Infinity, -Infinity]
    const ticks = body.events
      .filter((event) => event.jd >= start.value && event.jd <= end.value)
      .map((event) => {
        const x = laneX(event.jd)
        const label = `${event.type} ${hourMinute(event.jd)}`
        const width = label.length * 6 + 8
        const row = x - width / 2 >= rows[0]! ? 0 : x - width / 2 >= rows[1]! ? 1 : -1
        if (row >= 0) rows[row] = x + width / 2
        const away = 22 + Math.max(row, 0) * 14
        return { key: event.jd, x, label: row < 0 ? '' : label, labelX: Math.min(Math.max(x, LANES.left + width / 2 - 20), LANES.right - width / 2 + 20), labelY: body.laneY + (body.above ? -away : away) }
      })
    return { key: body.key, name: body.name, y: body.laneY, periods, ticks }
  }),
)

/** Midnights within the span, in the times on show, and its two ends: the marks under the lanes. */
const axis = computed(() => {
  const y = lanesHeight.value - 12
  const marks = [
    { x: LANES.left, label: `${dayLabel(start.value)} ${hourMinute(start.value)}`, anchor: 'start', line: false },
    { x: LANES.right, label: `${dayLabel(end.value)} ${hourMinute(end.value)}`, anchor: 'end', line: false },
  ]
  // Each midnight is where a day number begins.
  for (let day = dayNumber(start.value) + 1; ; day += 1) {
    const at = day - 0.5 - shift.value / 86_400
    if (at >= end.value) break
    const x = laneX(at)
    // Its label is left out where it would run into one of the ends'.
    const clear = x - LANES.left > 150 && LANES.right - x > 150
    marks.push({ x, label: clear ? `${dayLabel(at + 1e-6)} 00:00` : '', anchor: 'middle', line: true })
  }
  return { y, marks }
})

const place = computed(() => {
  const geo = props.result.geo
  const part = (value: number, plus: string, minus: string) => `${Math.abs(value).toFixed(1)}°${value < 0 ? minus : plus}`
  return `${part(geo.lat, 'N', 'S')} ${part(geo.lng, 'E', 'W')}`
})

// Playing: hours of the span per second of the clock.
const speed = ref(2)
const playing = ref(typeof matchMedia !== 'function' || !matchMedia('(prefers-reduced-motion: reduce)').matches)
let frame = 0
let last: number | null = null

function tick(time: number) {
  if (last !== null) {
    jd.value += (((time - last) / 1000) * speed.value) / 24
    if (jd.value > end.value) jd.value = start.value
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
onBeforeUnmount(() => cancelAnimationFrame(frame))

// The lanes can be dragged along, which stops the playing.
const lanesSvg = ref<SVGSVGElement | null>(null)
let dragging = false
function seek(event: PointerEvent) {
  const box = lanesSvg.value?.getBoundingClientRect()
  if (!box) return
  const x = ((event.clientX - box.left) / box.width) * W
  jd.value = start.value + Math.max(0, Math.min(1, (x - LANES.left) / (LANES.right - LANES.left))) * span.value
}
function onDown(event: PointerEvent) {
  dragging = true
  playing.value = false
  lanesSvg.value?.setPointerCapture(event.pointerId)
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
  // A fifth of an hour at a time, or an hour with Shift.
  jd.value = Math.max(start.value, Math.min(end.value, jd.value + (step * (event.shiftKey ? 1 : 0.2)) / 24))
}
</script>

<template>
  <div v-if="ready" ref="root" class="transit-paths fullscreen-view">
    <div class="transit-paths-controls">
      <b-button size="is-small" :icon-left="playing ? 'pause' : 'play'" @click="playing = !playing">{{ playing ? 'Pause' : 'Play' }}</b-button>
      <label class="transit-paths-speed">
        Speed
        <input v-model.number="speed" type="range" min="0.5" max="8" step="0.5" aria-label="Hours of the span played each second" />
        <span class="transit-paths-speed-value">{{ speed }} h / s</span>
      </label>
      <span class="transit-paths-clock"><UtcTime :value="jd" /></span>
      <FullscreenToggle :active="fullscreen.active.value" @toggle="fullscreen.toggle" />
    </div>

    <div class="transit-paths-cards">
      <div v-for="state in states" :key="state.body.key" class="transit-paths-card" :style="{ '--body-colour': `rgb(${state.body.colour})` }">
        <p class="transit-paths-card-title">
          {{ state.body.name }}<template v-if="state.period"> · {{ state.period.type }} phase</template>
        </p>
        <template v-if="state.period">
          <div class="transit-paths-bar" role="progressbar" :aria-valuenow="Math.round(state.period.progress * 100)" aria-valuemin="0" aria-valuemax="100">
            <div :style="{ width: `${(state.period.progress * 100).toFixed(1)}%` }" />
          </div>
          <p>
            Progress <strong>{{ (state.period.progress * 100).toFixed(1) }}%</strong> · next {{ state.period.next.type }} {{ clockText(state.period.next.jd) }}
          </p>
        </template>
        <p v-if="state.place">
          Alt. <strong>{{ state.place.alt.toFixed(1) }}°</strong> · Azi. {{ state.place.azi.toFixed(1) }}°
          <template v-if="state.place.lng !== null"> · Lng. <DegreeValue :value="state.place.lng" /></template>
        </p>
        <p v-if="state.place && state.place.phase !== null && state.place.phaseMinutes !== null">
          Phase <strong>{{ state.place.phase }}</strong> · {{ elapsed(state.place.phaseMinutes) }}
          <template v-if="state.lit !== null"> · {{ (state.lit * 100).toFixed(0) }}% lit</template>
        </p>
      </div>
    </div>

    <div class="transit-paths-panes">
      <svg class="transit-paths-chart is-sky" :viewBox="`0 0 ${W} ${SKY.height}`" role="img" :aria-label="`The bodies in the sky at ${place}, with their risings, settings and meridian transits`">
        <text class="transit-paths-label" :x="W / 2" :y="SKY.top - 18">Sky at {{ place }} · azimuth from north against altitude · labelled points are the API events</text>
        <rect class="transit-paths-daylight" :x="SKY.left" :y="SKY.top" :width="SKY.right - SKY.left" :height="skyY(0) - SKY.top" :fill-opacity="daylight" />
        <rect class="transit-paths-ground" :x="SKY.left" :y="skyY(0)" :width="SKY.right - SKY.left" :height="skyY(SKY.lowest) - skyY(0)" />
        <g v-for="alt in ALTITUDE_LINES" :key="alt">
          <line class="transit-paths-grid" :x1="SKY.left" :x2="SKY.right" :y1="skyY(alt)" :y2="skyY(alt)" />
          <text class="transit-paths-label is-small is-end" :x="SKY.left - 6" :y="skyY(alt)">{{ alt > 0 ? '+' : '' }}{{ alt }}°</text>
        </g>
        <g v-for="[name, azi] in COMPASS" :key="azi">
          <line class="transit-paths-grid" :x1="skyX(azi)" :x2="skyX(azi)" :y1="SKY.top" :y2="skyY(SKY.lowest)" />
          <text class="transit-paths-compass" :x="skyX(azi)" :y="skyY(SKY.lowest) + 13">{{ name }}</text>
        </g>
        <line class="transit-paths-horizon" :x1="SKY.left" :x2="SKY.right" :y1="skyY(0)" :y2="skyY(0)" />
        <text class="transit-paths-label is-small is-end" :x="SKY.left - 6" :y="skyY(0)">0°</text>
        <g v-for="path in paths" :key="path.key">
          <polyline v-for="(run, i) in path.runs" :key="i" class="transit-paths-path" :points="run" :stroke="`rgb(${path.colour})`" />
        </g>
        <g v-for="event in skyEvents" :key="event.key">
          <circle :cx="event.x" :cy="event.y" r="3" :fill="`rgb(${event.colour})`" />
          <text class="transit-paths-event" :x="event.labelX" :y="event.labelY" :fill="`rgb(${event.colour})`">{{ event.label }}</text>
        </g>
        <template v-for="state in states" :key="state.body.key">
          <g v-if="state.place">
            <title>{{ state.body.name }}</title>
            <template v-if="state.angle !== null">
              <circle class="transit-paths-dark" :cx="skyX(state.place.azi)" :cy="skyY(state.place.alt)" r="9" />
              <path class="transit-paths-lit" :d="litPath(skyX(state.place.azi), skyY(state.place.alt), 9, state.angle)" />
            </template>
            <circle v-else :cx="skyX(state.place.azi)" :cy="skyY(state.place.alt)" r="9" :fill="`rgb(${state.body.colour})`" />
          </g>
        </template>
      </svg>

      <svg
        ref="lanesSvg"
        class="transit-paths-chart is-lanes"
        :viewBox="`0 0 ${W} ${lanesHeight}`"
        role="img"
        aria-label="The span, with each body's periods between its risings, settings and meridian transits"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="dragging = false"
        @pointercancel="dragging = false"
      >
        <g v-for="mark in axis.marks" :key="`${mark.x}-${mark.anchor}`">
          <line v-if="mark.line" class="transit-paths-midnight" :x1="mark.x" :x2="mark.x" :y1="LANES.first - 30" :y2="axis.y - 14" />
          <text class="transit-paths-label is-small" :class="`is-${mark.anchor}`" :x="mark.x" :y="axis.y">{{ mark.label }}</text>
        </g>
        <g v-for="lane in lanes" :key="lane.key">
          <rect class="transit-paths-lane" :x="LANES.left" :y="lane.y - LANES.half" :width="LANES.right - LANES.left" :height="LANES.half * 2" />
          <rect v-for="period in lane.periods" :key="period.key" :x="period.x" :y="lane.y - LANES.half" :width="period.width" :height="LANES.half * 2" :fill="period.fill" />
          <text class="transit-paths-lane-name" :x="LANES.left - 8" :y="lane.y">{{ lane.name }}</text>
          <g v-for="tick in lane.ticks" :key="tick.key">
            <line class="transit-paths-tick" :x1="tick.x" :x2="tick.x" :y1="lane.y - 12" :y2="lane.y + 12" />
            <text class="transit-paths-tick-label" :x="tick.labelX" :y="tick.labelY">{{ tick.label }}</text>
          </g>
        </g>
        <line class="transit-paths-now" :x1="laneX(jd)" :x2="laneX(jd)" :y1="LANES.first - 24" :y2="axis.y - 18" />
        <circle
          class="transit-paths-handle"
          :cx="laneX(jd)"
          :cy="LANES.first - 24"
          r="5"
          tabindex="0"
          role="slider"
          aria-label="Moment shown"
          :aria-valuemin="0"
          :aria-valuemax="Math.round(span * 24)"
          :aria-valuenow="Math.round((jd - start) * 24)"
          :aria-valuetext="`${dayLabel(jd)} ${clockText(jd)}`"
          @keydown="onKey"
        />
      </svg>
    </div>
    <p class="transit-paths-note">
      Lane shading: rise → mc → set → ic phases (coloured above the horizon, grey below) · clock times are {{ zone }} · drag to scrub
    </p>
  </div>
</template>
