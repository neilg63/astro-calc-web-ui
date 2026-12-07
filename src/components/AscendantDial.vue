<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ZODIAC_SIGNS, signDmsParts } from '../lib/degrees'
import { signGlyphClass } from '../lib/glyphs'
import GlyphText from './GlyphText.vue'
import { formatJd } from '../lib/format'
import { useTimeBasis } from '../lib/timeBasis'
import { useDateFormat } from '../lib/dateFormat'
import { useFullscreen } from '../lib/fullscreen'
import FullscreenToggle from './FullscreenToggle.vue'

/**
 * A 24-hour dial of the ascendant: one day round the face, midnight at the top, with a wedge
 * for each sign as wide as the time it spends rising. The day runs anticlockwise, so that the
 * signs follow one another the way they do in a horoscope. A hand sweeps through the series,
 * and the wedges are redrawn for each day it enters.
 *
 * Signs that rise quickly (at high latitudes some take only minutes) have wedges too thin to
 * write in: their labels are set smaller and moved outwards until none overlaps another.
 *
 * The clock is local time at the stored location's offset when times are shown that way, and
 * UTC otherwise.
 */
const props = defineProps<{
  /** The ascendant at even steps, in order of time. */
  samples: { jd: number; lng: number }[]
  /** The moment asked for, where the hand starts. */
  moment?: number | null
  /** The place, named at the centre of the dial. */
  caption?: string
}>()

const root = ref<HTMLElement | null>(null)
const fullscreen = useFullscreen(root)
const basis = useTimeBasis()
const dates = useDateFormat()

const CX = 340
const CY = 270
const R_FACE = 150
const R_WEDGE = 210
const R_DURATION = 232
const R_TIME = 258
const MINUTES = 1440
/** Seconds a day takes to play at each speed on offer. */
const SPEEDS = [96, 48, 24, 12, 6]
/** The widest step between samples from which the signs' rising times can still be found. */
const MAX_STEP = 2 / 24 + 1e-6
/** A wedge narrower than this many minutes has no room for a full-size symbol or its length. */
const MIN_LABELLED = 18
/** Pixels along the middle of a wedge for each minute it is wide. */
const ARC_PER_MINUTE = ((2 * Math.PI) / MINUTES) * ((R_FACE + R_WEDGE) / 2)
/** Text sizes of the outer labels: of a roomy wedge and of a thin one. */
const LABEL_SIZE = 12
const TIGHT_SIZE = 10
/** How far out a label moves at a time to get clear of the others, and how often it may. */
const LABEL_STEP = 7
const LABEL_TRIES = 16

const mod = (a: number, b: number) => ((a % b) + b) % b

/** Clock time is this many days ahead of UT. */
const shift = computed(() => (basis.mode.value === 'local' ? (basis.offset.value ?? 0) / 86_400 : 0))
const zone = computed(() => (basis.mode.value === 'local' ? basis.offsetLabel.value : 'UTC'))

const first = computed(() => props.samples[0]?.jd ?? 0)
const last = computed(() => props.samples[props.samples.length - 1]?.jd ?? 0)
const step = computed(() => (props.samples.length > 1 ? (last.value - first.value) / (props.samples.length - 1) : 0))
const usable = computed(() => props.samples.length > 2 && step.value > 0 && step.value <= MAX_STEP)

/** The longitudes as one unbroken run, each step taken the short way round. */
const run = computed(() => {
  const out: number[] = []
  props.samples.forEach((s, i) => {
    const before = props.samples[i - 1]
    out.push(before ? out[i - 1]! + (mod(s.lng - before.lng + 180, 360) - 180) : s.lng)
  })
  return out
})

/** The unbroken longitude at any time within the series, on a smooth curve through the samples. */
function longitudeAt(jd: number): number {
  const u = run.value
  const n = u.length
  const x = Math.min(Math.max((jd - first.value) / step.value, 0), n - 1)
  const i = Math.min(Math.floor(x), n - 2)
  const t = x - i
  const p1 = u[i]!
  const p2 = u[i + 1]!
  const p0 = u[i - 1] ?? 2 * p1 - p2
  const p3 = u[i + 2] ?? 2 * p2 - p1
  return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
}

const signAt = (jd: number) => Math.floor(longitudeAt(jd) / 30)

/** The time shown, as a Julian Day. */
const position = ref(0)
const playing = ref(false)
const live = ref(false)
const secondsPerDay = ref(24)
let frame = 0
let lastFrame = 0

const nowJd = () => Date.now() / 86_400_000 + 2_440_587.5
/** Whether the present moment lies within the series, so that the hand can follow the clock. */
const canGoLive = () => usable.value && nowJd() >= first.value && nowJd() <= last.value

function stop() {
  playing.value = false
  live.value = false
  cancelAnimationFrame(frame)
}

function tick(now: number) {
  if (live.value) {
    if (!canGoLive()) return stop()
    position.value = nowJd()
  } else {
    position.value = Math.min(last.value, position.value + (now - lastFrame) / 1000 / secondsPerDay.value)
    if (position.value >= last.value) return stop()
  }
  lastFrame = now
  frame = requestAnimationFrame(tick)
}

function start() {
  cancelAnimationFrame(frame)
  lastFrame = performance.now()
  frame = requestAnimationFrame(tick)
}

function toggle() {
  if (playing.value) return stop()
  if (!usable.value) return
  live.value = false
  // Playing from the end starts again.
  if (position.value >= last.value) position.value = first.value
  playing.value = true
  start()
}

function toggleLive() {
  if (live.value) return stop()
  if (!canGoLive()) return
  playing.value = false
  live.value = true
  position.value = nowJd()
  start()
}

/** Dragging the slider takes over from the animation. */
function seek(value: number) {
  stop()
  position.value = value
}

/** The reference time, where it lies within the series. */
const reference = computed(() => {
  const m = props.moment
  return typeof m === 'number' && m >= first.value && m <= last.value ? m : null
})

function toReference() {
  stop()
  position.value = reference.value ?? first.value
}

// A new result opens at the reference time.
watch(() => props.samples, toReference, { immediate: true })
onBeforeUnmount(stop)

/** The day on the face, counted in whole days of clock time. */
const day = computed(() => Math.floor(position.value + shift.value + 0.5))
/** Minutes of clock time since midnight. */
const minute = computed(() => mod(position.value + shift.value + 0.5, 1) * MINUTES)

interface Segment {
  sign: number
  /** Minutes since midnight at which the sign starts and stops rising, within the day. */
  from: number
  to: number
  /** Whether the sign really begins and ends at those times, not at midnight or the end of the series. */
  startsHere: boolean
  whole: boolean
}

/** The signs rising through the day on the face, as far as the series covers it. */
const segments = computed<Segment[]>(() => {
  if (!usable.value) return []
  const midnight = day.value - 0.5 - shift.value
  const at = (m: number) => midnight + m / MINUTES
  const open = Math.max(0, Math.ceil((first.value - midnight) * MINUTES - 1e-6))
  const close = Math.min(MINUTES, Math.floor((last.value - midnight) * MINUTES + 1e-6))
  if (close <= open) return []
  const out: Segment[] = []
  let sign = signAt(at(open))
  let from = open
  let startsHere = false
  for (let m = open + 1; m <= close; m++) {
    const next = signAt(at(m))
    if (next === sign) continue
    // The change lies within this minute: halve it down to the moment.
    let lo = m - 1
    let hi = m
    for (let k = 0; k < 20; k++) {
      const mid = (lo + hi) / 2
      if (signAt(at(mid)) === sign) lo = mid
      else hi = mid
    }
    out.push({ sign: mod(sign, 12), from, to: hi, startsHere, whole: startsHere })
    sign = next
    from = hi
    startsHere = true
  }
  out.push({ sign: mod(sign, 12), from, to: close, startsHere, whole: false })
  return out
})

/** Where a minute of the day falls at a radius: midnight at the top, running anticlockwise. */
function point(m: number, r: number): { x: number; y: number } {
  const a = (-(m / MINUTES) * 360 - 90) * (Math.PI / 180)
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) }
}

function wedge(s: Segment): string {
  const a = point(s.from, R_WEDGE)
  const b = point(s.to, R_WEDGE)
  const c = point(s.to, R_FACE)
  const d = point(s.from, R_FACE)
  const large = s.to - s.from > MINUTES / 2 ? 1 : 0
  return `M${a.x} ${a.y}A${R_WEDGE} ${R_WEDGE} 0 ${large} 0 ${b.x} ${b.y}L${c.x} ${c.y}A${R_FACE} ${R_FACE} 0 ${large} 1 ${d.x} ${d.y}Z`
}

const pad = (n: number) => String(n).padStart(2, '0')
function clock(m: number): string {
  const whole = Math.round(m) % MINUTES
  return `${pad(Math.floor(whole / 60))}:${pad(whole % 60)}`
}
function length(m: number): string {
  const whole = Math.round(m)
  return `${Math.floor(whole / 60)}h${pad(whole % 60)}`
}

/** A sign's rising time as briefly as it can be said: `14m`, `1h05`. */
function brief(m: number): string {
  const whole = Math.round(m)
  return whole < 60 ? `${whole}m` : length(whole)
}

interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** The space a line of text takes when centred on a point. Glyphs average 0.56 of their size. */
function boxAt(at: { x: number; y: number }, glyphs: number, size: number): Box {
  const w = (glyphs * size * 0.56) / 2 + 2
  const h = size / 2 + 1.5
  return { x0: at.x - w, y0: at.y - h, x1: at.x + w, y1: at.y + h }
}

const clash = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** A wedge narrower than this many pixels shares the depth of the ring with its neighbours. */
const SYMBOL_ROOM = 24
/** The radii thin wedges take turns at, so that the symbols of neighbours pass one another. */
const SYMBOL_LANES = [R_FACE + 13, (R_FACE + R_WEDGE) / 2, R_WEDGE - 13]

/**
 * Where a wedge's symbol goes and how large it is. A wide wedge has it full size in the
 * middle. A thin one has it smaller, on one of three radii in turn, so it may be wider than
 * its own wedge without meeting the next; `symbolSize` is 0 where it would be too small to read.
 */
function symbolPlace(width: number, middle: number, index: number) {
  const arc = width * ARC_PER_MINUTE
  if (arc >= SYMBOL_ROOM) return { symbolSize: null, symbolAt: point(middle, SYMBOL_LANES[1]!) }
  const size = Math.min(16, arc * 2.2)
  return { symbolSize: size >= 6 ? size : 0, symbolAt: point(middle, SYMBOL_LANES[index % 3]!) }
}

/** The wedges with their labels, each outer label moved out until it is clear of the rest. */
const layout = computed(() => {
  const taken: Box[] = []
  const wedges = segments.value.map((s, index) => {
    const width = s.to - s.from
    const roomy = width > MIN_LABELLED
    const middle = (s.from + s.to) / 2
    const lengthAt = point(middle, R_DURATION)
    const lengthText = length(width)
    // The lengths of the wide wedges stay where they are: the outer labels keep clear of them.
    if (roomy && s.whole) taken.push(boxAt(lengthAt, lengthText.length, LABEL_SIZE))
    return {
      ...s,
      index,
      roomy,
      path: wedge(s),
      name: ZODIAC_SIGNS[s.sign]!.name,
      symbol: `${ZODIAC_SIGNS[s.sign]!.symbol}︎`,
      ...symbolPlace(width, middle, index),
      lengthAt,
      lengthText,
      active: minute.value >= s.from && minute.value < s.to,
    }
  })
  const labelled = wedges.map((w) => {
    if (!w.startsHere) return { ...w, label: null }
    // A thin wedge says everything outside: when it starts, which sign it is and how long it lasts.
    const text = w.roomy ? clock(w.from) : w.whole ? `${clock(w.from)} ${w.symbol} ${brief(w.to - w.from)}` : `${clock(w.from)} ${w.symbol}`
    const size = w.roomy ? LABEL_SIZE : TIGHT_SIZE
    // The symbol's variation selector takes no room.
    const glyphs = text.replace(/\uFE0E/g, '').length
    let r = R_TIME
    let at = point(w.from, r)
    let box = boxAt(at, glyphs, size)
    for (let k = 0; k < LABEL_TRIES && taken.some((other) => clash(box, other)); k++) {
      r += LABEL_STEP
      at = point(w.from, r)
      box = boxAt(at, glyphs, size)
    }
    taken.push(box)
    const edge = Math.max(R_WEDGE + 2, r - size / 2 - 3)
    return { ...w, label: { text, at, tight: !w.roomy, leadFrom: point(w.from, R_WEDGE + 2), leadTo: point(w.from, edge) } }
  })
  // The drawing grows to hold labels that had to move beyond its usual edge.
  const x0 = Math.floor(Math.min(0, ...taken.map((b) => b.x0 - 2)))
  const y0 = Math.floor(Math.min(0, ...taken.map((b) => b.y0 - 2)))
  const x1 = Math.ceil(Math.max(680, ...taken.map((b) => b.x1 + 2)))
  const y1 = Math.ceil(Math.max(540, ...taken.map((b) => b.y1 + 2)))
  return { wedges: labelled, viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}` }
})

/** The mark of the reference time on the face, while its day is the one shown. */
const referenceMark = computed(() => {
  if (reference.value === null || Math.floor(reference.value + shift.value + 0.5) !== day.value) return null
  const m = mod(reference.value + shift.value + 0.5, 1) * MINUTES
  const tip = point(m, R_FACE - 2)
  const a = point(m - 9, R_FACE - 14)
  const b = point(m + 9, R_FACE - 14)
  return { points: `${tip.x},${tip.y} ${a.x},${a.y} ${b.x},${b.y}`, label: clock(Math.floor(m)) }
})

const hours = Array.from({ length: 24 }, (_, k) => ({
  k,
  major: k % 3 === 0,
  from: point(k * 60, R_FACE),
  to: point(k * 60, k % 3 ? R_FACE - 9 : R_FACE - 16),
  at: point(k * 60, R_FACE - 32),
  label: pad(k),
}))

const ascendant = computed(() => (usable.value ? mod(longitudeAt(position.value), 360) : null))
const ascendantText = computed(() => {
  if (ascendant.value === null) return ''
  const p = signDmsParts(ascendant.value)
  return `Ascendant ${p.deg} ${p.symbol}︎ ${p.min}′`
})
const ascendantSign = computed(() => (ascendant.value === null ? '' : ZODIAC_SIGNS[Math.floor(ascendant.value / 30)]!.name))
/** The date on the face and the time of the hand. */
/** The date of the moment shown: local dates in the form of the settings, UTC ones as `YYYY-MM-DD`. */
const dateText = computed(() => (basis.mode.value === 'local' ? dates.date(position.value, basis.offset.value ?? 0) : formatJd(position.value, 'utc').slice(0, 10)))
/** The clock time of the moment shown, in the same way; the dial's own labels stay `hh:mm`. */
const clockText = computed(() => (basis.mode.value === 'local' ? dates.time(position.value, basis.offset.value ?? 0, false) : clock(Math.floor(minute.value))))
const place = computed(() => {
  const text = props.caption ?? ''
  return text.length > 34 ? `${text.slice(0, 33)}…` : text
})
</script>

<template>
  <div ref="root" class="ascendant-dial fullscreen-view">
    <b-notification v-if="!usable" type="is-warning is-light" :closable="false">
      The dial needs at least 12 samples per day to find when each sign rises.
    </b-notification>
    <template v-else>
      <div class="timeline-wheel-controls">
        <b-button size="is-small" type="is-primary" :icon-left="playing ? 'pause' : 'play'" @click="toggle">
          {{ playing ? 'Pause' : position >= last ? 'Replay' : 'Sweep' }}
        </b-button>
        <b-tooltip :label="canGoLive() ? 'Follow the clock' : 'The present moment is outside this timeline'" position="is-bottom">
          <b-button size="is-small" icon-left="clock-outline" :type="live ? 'is-info' : undefined" :disabled="!canGoLive()" :aria-pressed="live" @click="toggleLive">Live</b-button>
        </b-tooltip>
        <b-tooltip v-if="reference !== null" label="Back to the reference time" position="is-bottom">
          <b-button size="is-small" icon-left="target" aria-label="Back to the reference time" :disabled="position === reference" @click="toReference" />
        </b-tooltip>
        <b-field class="timeline-wheel-speed" label="Speed" label-position="on-border">
          <b-select v-model="secondsPerDay" size="is-small">
            <option v-for="s in SPEEDS" :key="s" :value="s">{{ s }} s / day</option>
          </b-select>
        </b-field>
        <input
          class="timeline-wheel-slider"
          type="range"
          :min="first"
          :max="last"
          step="any"
          :value="position"
          aria-label="Position in the timeline"
          @input="seek(Number(($event.target as HTMLInputElement).value))"
        />
        <FullscreenToggle :active="fullscreen.active.value" @toggle="fullscreen.toggle" />
      </div>

      <svg class="ascendant-dial-chart" :viewBox="layout.viewBox" role="img" aria-label="The signs rising through the day, with a hand at the time shown">
        <g v-for="s in layout.wedges" :key="`${day}-${s.index}`">
          <path class="ascendant-dial-wedge" :class="[s.sign % 2 ? 'is-odd' : 'is-even', { 'is-active': s.active }]" :d="s.path">
            <title>{{ s.name }}: {{ clock(s.from) }} to {{ clock(s.to) }}</title>
          </path>
          <text v-if="s.symbolSize !== 0" class="ascendant-dial-sign" :style="s.symbolSize ? { fontSize: `${s.symbolSize}px` } : undefined" :x="s.symbolAt.x" :y="s.symbolAt.y">
            <tspan :class="signGlyphClass(s.sign)">{{ s.symbol }}</tspan>
          </text>
          <text v-if="s.roomy && s.whole" class="ascendant-dial-length" :x="s.lengthAt.x" :y="s.lengthAt.y">{{ s.lengthText }}</text>
          <template v-if="s.label">
            <line class="ascendant-dial-lead" :x1="s.label.leadFrom.x" :y1="s.label.leadFrom.y" :x2="s.label.leadTo.x" :y2="s.label.leadTo.y" />
            <text class="ascendant-dial-time" :class="{ 'is-tight': s.label.tight }" :x="s.label.at.x" :y="s.label.at.y">
              <title>{{ s.name }}: {{ clock(s.from) }} to {{ clock(s.to) }}</title>
              <GlyphText svg :text="s.label.text" />
            </text>
          </template>
        </g>

        <circle class="ascendant-dial-ring" :cx="CX" :cy="CY" :r="R_FACE" />
        <circle class="ascendant-dial-ring" :cx="CX" :cy="CY" :r="R_WEDGE" />
        <g v-for="h in hours" :key="h.k">
          <line class="ascendant-dial-hour" :class="{ 'is-major': h.major }" :x1="h.from.x" :y1="h.from.y" :x2="h.to.x" :y2="h.to.y" />
          <text v-if="h.major" class="ascendant-dial-hour-label" :x="h.at.x" :y="h.at.y">{{ h.label }}</text>
        </g>

        <polygon v-if="referenceMark" class="ascendant-dial-reference" :points="referenceMark.points">
          <title>Reference time: {{ referenceMark.label }} {{ zone }}</title>
        </polygon>

        <text class="ascendant-dial-place" :x="CX" :y="CY - 74">{{ place }}</text>
        <text class="ascendant-dial-clock" :x="CX" :y="CY - 48">{{ dateText }} {{ clockText }} {{ zone }}{{ live ? ' · live' : '' }}</text>
        <text class="ascendant-dial-ascendant" :x="CX" :y="CY - 26">
          <title>{{ ascendantSign }}</title>
          <GlyphText svg :text="ascendantText" />
        </text>

        <g class="ascendant-dial-hand" :transform="`rotate(${-(minute / MINUTES) * 360} ${CX} ${CY})`">
          <line :x1="CX" :y1="CY + 16" :x2="CX" :y2="CY - 190" />
          <polygon :points="`${CX},${CY - 212} ${CX - 8},${CY - 190} ${CX + 8},${CY - 190}`" />
        </g>
        <circle class="ascendant-dial-hub" :cx="CX" :cy="CY" r="5" />
      </svg>

      <p class="ascendant-dial-legend">The day runs anticlockwise · wedge size = time the sign holds the ascendant · outer labels = when each sign starts rising</p>
    </template>
  </div>
</template>
