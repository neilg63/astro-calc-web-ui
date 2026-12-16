<script lang="ts">
/** Whether the last loop drawn was playing, so that the next one goes on as it was though it is drawn afresh. */
let wasPlaying: boolean | null = null
/** The loop's width over its height as last drawn in the page: kept over the whole screen, and from one retrograde to the next. */
let loopShape = 3
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { formatLongitudeTooltip, signDmsParts } from '../lib/degrees'
import { useDateFormat } from '../lib/dateFormat'
import { useTimeBasis } from '../lib/timeBasis'
import { bodyGlyphClass } from '../lib/glyphs'
import { bodySymbol } from '../lib/bodies'
import { around, between, mod360, monthStarts, shortDate, turn, type RetrogradeMarker } from '../lib/retrogradeSamples'
import { round } from '../lib/format'
import GlyphText from './GlyphText.vue'
import UtcTime from './UtcTime.vue'
import DegreeValue from './DegreeValue.vue'
import FullscreenToggle from './FullscreenToggle.vue'
import InfoNote from './InfoNote.vue'
import RetrogradePhases from './RetrogradePhases.vue'
import RetrogradeOrbits, { SQUEEZED_BEYOND } from './RetrogradeOrbits.vue'
import type { MotionEvent, MotionSample } from '../api/types'

/**
 * One retrograde of a body, played as an animation: its path across the sky, ecliptic
 * longitude against latitude with east on the left, from the day it enters the shadow of the
 * retrograde to the day it leaves it; and a line of the span, which can be dragged along.
 *
 * Everything is drawn from one `/timeline` answer with `stations=1` and `pheno=1`: the
 * body's samples and the events of its retrograde, and the Sun's samples, which give the
 * conjunction or opposition in the middle of the loop.
 */
interface Series {
  key: string
  items: MotionSample[]
  stations?: MotionEvent[]
}

const props = defineProps<{
  /** The body's key and name. */
  body: string
  name: string
  /** The bodies of the timeline: the one on show and the Sun (`su`). */
  bodies: Series[]
  /** Whether the pane is on show: the animation rests while it is not. */
  active: boolean
  /**
   * The drawing: the path across the sky (`loop`, the default), the retrograde along a line
   * of time (`phases`), or the Earth and the body round the Sun (`orbits`), which needs the
   * samples to carry `helio` positions and the Earth (`ea`) to be among the bodies.
   */
  view?: 'loop' | 'phases' | 'orbits'
  /**
   * Whether the block round the drawing (the nearest `.fullscreen-view`, which the parent owns so
   * that it outlasts a change of retrograde) has the whole screen: the drawing then fills it.
   */
  fullscreen?: boolean
}>()
const emit = defineEmits<{ previous: []; next: []; 'toggle-fullscreen': [] }>()
/** Whether the span plays again at its end, rather than going on to the next retrograde. */
const repeat = defineModel<boolean>('repeat', { default: false })
/** Whether only the retrograde and its shadows are drawn, rather than the whole span given. */
const zoom = defineModel<boolean>('zoom', { default: false })

/** The drawing is as wide as the room it is given, a unit to a pixel, and as tall as the window leaves. */
const root = ref<HTMLElement | null>(null)
const chart = ref<HTMLElement | null>(null)
const readout = ref<HTMLElement | null>(null)
/** The buttons, which stand under the line of the span. */
const controls = ref<HTMLElement | null>(null)
/** The settings, the moment and the speed, which stand over it. */
const head = ref<HTMLElement | null>(null)
const SPAN_LINE_HEIGHT = 64
/** The phases are no taller than this: their boxes in the top corners, and the labels of the line just under them. */
const PHASES_TALLEST = 340
const size = reactive({ width: 760, height: 404, above: 0 })
function measure() {
  const width = root.value?.clientWidth
  if (!width) return
  size.width = Math.max(300, Math.round(width))
  // What the window leaves below the chart's top with the page unscrolled, less the line of the
  // span beneath it, so that both are in sight at once; within reason for the width.
  // Figures standing above the drawing, not over it, come off the room as well.
  const figures = readout.value && !readout.value.classList.contains('is-over') ? readout.value.getBoundingClientRect().height + 8 : 0
  // Over the whole screen it is that block which scrolls, not the page.
  const screen = props.fullscreen ? root.value?.closest<HTMLElement>('.fullscreen-view') : null
  const edge = chart.value?.getBoundingClientRect().top ?? 300
  const top = (screen ? edge - screen.getBoundingClientRect().top + screen.scrollTop : edge + window.scrollY) + figures
  const room = (screen ? screen.clientHeight : window.innerHeight) - top - SPAN_LINE_HEIGHT - [head.value?.classList.contains('is-over') ? null : head.value, controls.value].reduce((sum, row) => sum + (row ? row.getBoundingClientRect().height + 8 : 0), 0) - 16
  // The orbits are round, and want more height than the other drawings can do with.
  // The phases need no more than their hill and the labels over it.
  const most = props.view === 'phases' && !screen ? Math.min(room, PHASES_TALLEST) : room
  // The loop keeps over the whole screen the wide shape it has in the page: taller, its latitudes would be stretched.
  const loop = (props.view ?? 'loop') === 'loop'
  const widest = loop && screen ? Math.min(most, size.width / loopShape) : most
  size.height = Math.round(Math.max(props.view === 'orbits' ? 420 : 280, Math.min(widest, size.width * 0.9)))
  // What stands in the block above the drawing itself: figures in a row, settings not laid over it.
  const drawing = chart.value?.querySelector('svg')
  size.above = drawing && chart.value ? Math.round(drawing.getBoundingClientRect().top - chart.value.getBoundingClientRect().top) : 0
  if (loop && !screen) loopShape = Math.max(2, size.width / size.height)
}
let observer: ResizeObserver | null = null
watch(root, (element) => {
  observer?.disconnect()
  if (!element) return
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(element)
})
onMounted(() => window.addEventListener('resize', measure))
watch(() => [props.view, props.fullscreen], measure, { flush: 'post' })
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', measure)
})
const W = computed(() => size.width)
/** The chart: the plot's edges within the drawing. */
/** Over the path's frame, where there is room, a band for the moment and the settings: clear of the path and its labels. */
const HEAD_BAND = 36
const PLOT = computed(() => ({ left: 58, right: W.value - 18, top: W.value >= 720 ? 12 + HEAD_BAND : 18, bottom: size.height - 52 }))
const CHART_BOX = computed(() => `0 0 ${W.value} ${size.height}`)
/** The line of the span. */
const LINE = computed(() => ({ left: 40, right: W.value - 40, y: 30 }))
const LINE_BOX = computed(() => `0 0 ${W.value} ${SPAN_LINE_HEIGHT}`)
/** The planets inside the Earth's orbit, which pass between it and the Sun as they turn back. */
const INNER = ['me', 've']

/** A sample with its longitude unwrapped, so that a loop over 0° Aries stays in one piece. */
type Point = MotionSample & { u: number }

const series = computed(() => props.bodies.find((b) => b.key === props.body))
const sunItems = computed(() => props.bodies.find((b) => b.key === 'su')?.items ?? [])
/** The whole span given, of which the zoom draws the middle. */
const wholeTrack = computed<Point[]>(() => {
  const items = series.value?.items ?? []
  let u = 0
  return items.map((s, i) => {
    u = i === 0 ? s.lng : u + turn(s.lng - items[i - 1]!.lng)
    return { ...s, u }
  })
})
const wholeStart = computed(() => wholeTrack.value[0]?.jd ?? 0)
const wholeEnd = computed(() => wholeTrack.value.at(-1)?.jd ?? 0)
/** The path drawn: the whole span, or zoomed in, the retrograde with its shadows and a little either side. */
const track = computed<Point[]>(() => {
  const c = cycle.value
  if (!zoom.value || !c) return wholeTrack.value
  const [from, to] = [(c.shadowStart ?? c.retroStart).jd, (c.shadowEnd ?? c.retroEnd).jd]
  const margin = Math.max(4, (to - from) * 0.1)
  const near = wholeTrack.value.filter((p) => p.jd >= from - margin && p.jd <= to + margin)
  return near.length > 1 ? near : wholeTrack.value
})
const start = computed(() => track.value[0]?.jd ?? 0)
const end = computed(() => track.value.at(-1)?.jd ?? 0)
const days = computed(() => Math.max(end.value - start.value, 0))

/** The body at a moment, read between its samples. */
function at(jd: number) {
  const s = around(track.value, jd)
  if (!s) return { u: 0, lng: 0, lat: 0, speed: 0, sample: null as Point | null }
  const u = between(s.a.u, s.b.u, s.f)
  return { u, lng: mod360(u), lat: between(s.a.lat, s.b.lat, s.f), speed: between(s.a.lng_speed, s.b.lng_speed, s.f), sample: s.f < 0.5 ? s.a : s.b }
}
/** How far the body's longitude is ahead of the Sun's at a moment, -180° to 180°. */
function aheadOfSun(jd: number): number | null {
  const s = around(sunItems.value, jd)
  if (!s) return null
  return turn(at(jd).lng - (s.a.lng + turn(s.b.lng - s.a.lng) * s.f))
}

/** The retrograde on show: the one that starts nearest the middle of the span, with its shadows. */
const cycle = computed(() => {
  const events = series.value?.stations ?? []
  const middle = (wholeStart.value + wholeEnd.value) / 2
  const starts = events.filter((e) => e.type === 'retro-start' && e.jd >= wholeStart.value && e.jd <= wholeEnd.value)
  const retroStart = starts.reduce<MotionEvent | null>((best, e) => (!best || Math.abs(e.jd - middle) < Math.abs(best.jd - middle) ? e : best), null)
  if (!retroStart) return null
  const retroEnd = events.find((e) => e.type === 'retro-end' && e.jd > retroStart.jd)
  if (!retroEnd) return null
  const shadowStart = events.filter((e) => e.type === 'shadow-start' && e.jd < retroStart.jd).at(-1) ?? null
  const shadowEnd = events.find((e) => e.type === 'shadow-end' && e.jd > retroEnd.jd) ?? null
  return { shadowStart, retroStart, retroEnd, shadowEnd }
})

/** When the body is in line with the Sun in the middle of its retrograde: between two samples, where the difference of their longitudes changes sign. */
const alignment = computed(() => {
  const c = cycle.value
  if (!c || !sunItems.value.length) return null
  const inner = INNER.includes(props.body)
  const offset = (jd: number) => {
    const ahead = aheadOfSun(jd)
    return ahead === null ? null : inner ? ahead : turn(ahead - 180)
  }
  const inside = track.value.filter((p) => p.jd >= c.retroStart.jd && p.jd <= c.retroEnd.jd)
  for (let i = 1; i < inside.length; i++) {
    const [a, b] = [offset(inside[i - 1]!.jd), offset(inside[i]!.jd)]
    if (a === null || b === null || a === 0 || a > 0 === b > 0 || Math.abs(a - b) > 90) continue
    return { jd: between(inside[i - 1]!.jd, inside[i]!.jd, a / (a - b)), label: inner ? 'Inferior conjunction' : 'Opposition' }
  }
  return null
})

type Marker = RetrogradeMarker
/** The events of the retrograde, in order. */
const markers = computed<Marker[]>(() => {
  const c = cycle.value
  if (!c) return []
  const list: (Marker | null)[] = [
    c.shadowStart && { key: 'shadow-start', label: 'Enters shadow', jd: c.shadowStart.jd, lng: c.shadowStart.lng },
    { key: 'retro-start', label: 'Turns retrograde', jd: c.retroStart.jd, lng: c.retroStart.lng },
    alignment.value && { key: 'alignment', label: alignment.value.label, jd: alignment.value.jd, lng: at(alignment.value.jd).lng },
    { key: 'retro-end', label: 'Turns direct', jd: c.retroEnd.jd, lng: c.retroEnd.lng },
    c.shadowEnd && { key: 'shadow-end', label: 'Leaves shadow', jd: c.shadowEnd.jd, lng: c.shadowEnd.lng },
  ]
  return list.filter((m): m is Marker => m !== null && m.jd >= start.value && m.jd <= end.value)
})

// ---- The chart's scales ----

/** A step for an axis that gives no more than `most` lines over a range. */
function stepFor(range: number, most: number, steps: number[]): number {
  return steps.find((s) => range / s <= most) ?? steps.at(-1)!
}
const frame = computed(() => {
  const us = track.value.map((p) => p.u)
  const lats = track.value.map((p) => p.lat)
  const [uLow, uHigh] = [Math.min(...us), Math.max(...us)]
  const [latLow, latHigh] = [Math.min(...lats), Math.max(...lats)]
  // The path runs from edge to edge, as the line of the span below does; only a path that
  // covers no longitude to speak of is given room either side.
  const padU = uHigh - uLow < 0.8 ? 0.4 : 0
  const padLat = Math.max((latHigh - latLow) * 0.22, 0.4)
  const latMax = latHigh + padLat
  // Room under each end of the path for its date, which sits below it.
  const share = Math.min(42 / Math.max(PLOT.value.bottom - PLOT.value.top, 1), 0.4)
  const lowerEnd = Math.min(track.value[0]?.lat ?? latLow, track.value.at(-1)?.lat ?? latLow)
  const latMin = Math.min(latLow - padLat, (lowerEnd - share * latMax) / (1 - share))
  return { uMin: uLow - padU, uMax: uHigh + padU, latMin, latMax }
})
/** East is on the left, as in the sky seen from the northern hemisphere. */
const x = (u: number) => PLOT.value.left + ((frame.value.uMax - u) / (frame.value.uMax - frame.value.uMin)) * (PLOT.value.right - PLOT.value.left)
const y = (lat: number) => PLOT.value.bottom - ((lat - frame.value.latMin) / (frame.value.latMax - frame.value.latMin)) * (PLOT.value.bottom - PLOT.value.top)
/** How much taller a degree of latitude is drawn than a degree of longitude. */
const stretch = computed(() => {
  const f = frame.value
  return (PLOT.value.bottom - PLOT.value.top) / (f.latMax - f.latMin) / ((PLOT.value.right - PLOT.value.left) / (f.uMax - f.uMin))
})

/** A longitude by sign to the degree, the symbol as text and not as an emoji: `05° ♏`. */
function signDegree(lng: number): string {
  const p = signDmsParts(mod360(lng))
  return `${p.deg}° ${p.symbol}︎`
}
const lngTicks = computed(() => {
  const f = frame.value
  const step = stepFor(f.uMax - f.uMin, 9, [1, 2, 5, 10, 15, 30])
  const ticks: { x: number; label: string; edge: boolean; tip: string }[] = []
  for (let u = Math.ceil(f.uMin / step) * step; u <= f.uMax; u += step) ticks.push({ x: x(u), label: signDegree(u), edge: mod360(u) % 30 === 0, tip: formatLongitudeTooltip(mod360(u)) })
  return ticks
})
const latTicks = computed(() => {
  const f = frame.value
  const step = stepFor(f.latMax - f.latMin, 7, [0.1, 0.2, 0.5, 1, 2, 5])
  const ticks: { y: number; label: string; ecliptic: boolean }[] = []
  for (let n = Math.ceil(f.latMin / step); n * step <= f.latMax; n++) {
    const lat = n * step
    ticks.push({ y: y(lat), label: `${lat > 0 ? '+' : ''}${Number(lat.toFixed(1))}°`, ecliptic: n === 0 })
  }
  return ticks
})

/** The degrees the body passes three times, between the two stations: a band down the chart. */
const zone = computed(() => {
  const c = cycle.value
  if (!c) return null
  const [a, b] = [x(at(c.retroStart.jd).u), x(at(c.retroEnd.jd).u)]
  return { x: Math.min(a, b), width: Math.abs(a - b) }
})

// ---- The path ----

type Phase = 'direct' | 'pre' | 'retro' | 'post'
const PHASE_LABELS: Record<Phase, string> = { direct: 'Direct', pre: 'Direct, in the pre-shadow', retro: 'Retrograde', post: 'Direct, in the post-shadow' }
function phaseAt(jd: number): Phase {
  const c = cycle.value
  if (!c) return 'direct'
  if (jd >= c.retroStart.jd && jd <= c.retroEnd.jd) return 'retro'
  if (c.shadowStart && jd >= c.shadowStart.jd && jd < c.retroStart.jd) return 'pre'
  if (c.shadowEnd && jd > c.retroEnd.jd && jd <= c.shadowEnd.jd) return 'post'
  return 'direct'
}
/** The path in stretches, each of one phase, meeting exactly at the events. */
const stretches = computed(() => {
  const c = cycle.value
  const cuts = [start.value, c?.shadowStart?.jd, c?.retroStart.jd, c?.retroEnd.jd, c?.shadowEnd?.jd, end.value]
    .filter((jd): jd is number => typeof jd === 'number' && jd >= start.value && jd <= end.value)
    .sort((a, b) => a - b)
  const list: { phase: Phase; points: string; arrow: string }[] = []
  for (let i = 1; i < cuts.length; i++) {
    const [from, to] = [cuts[i - 1]!, cuts[i]!]
    if (to - from <= 0) continue
    const jds = [from, ...track.value.filter((p) => p.jd > from && p.jd < to).map((p) => p.jd), to]
    const points = jds.map((jd) => at(jd)).map((p) => `${x(p.u).toFixed(1)},${y(p.lat).toFixed(1)}`)
    // An arrowhead half way along, pointing the way the body moves.
    const middle = (from + to) / 2
    const [p, q] = [at(middle - 0.05), at(middle + 0.05)]
    const angle = (Math.atan2(y(q.lat) - y(p.lat), x(q.u) - x(p.u)) * 180) / Math.PI
    list.push({ phase: phaseAt(middle), points: points.join(' '), arrow: `translate(${x(at(middle).u).toFixed(1)} ${y(at(middle).lat).toFixed(1)}) rotate(${angle.toFixed(1)})` })
  }
  return list
})

/** A dot on the path at the start of each day, or of every few in a long span. */
const dayDots = computed(() => {
  const step = stepFor(days.value, 60, [1, 2, 5, 10, 20])
  const dots: { x: number; y: number }[] = []
  for (let jd = Math.ceil((start.value + 0.5) / step) * step - 0.5; jd <= end.value; jd += step) {
    const p = at(jd)
    dots.push({ x: x(p.u), y: y(p.lat) })
  }
  return { step, dots }
})

const dates = useDateFormat()
const basis = useTimeBasis()
/** A moment for a tooltip: the date and time in the form chosen, local where a place is known, then UTC. */
function whenTip(jd: number): string {
  const offset = basis.offset.value
  const local = dates.dateTime(jd, offset ?? 0)
  return `${local}${offset === null ? '' : ` ${basis.offsetLabel.value}`} (${dates.iso(jd)} UTC)`
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

/**
 * The events on the chart, each with a label set where it covers neither another label nor
 * the path: the places round the point are tried in turn and the least crowded one is taken.
 */
const callouts = computed(() => {
  const path = track.value.map((p) => ({ x: x(p.u), y: y(p.lat) }))
  // The two ends of the path drawn have a date alone, with its year.
  const ends: Marker[] = [
    { key: 'span-start', label: '', jd: start.value, lng: at(start.value).lng },
    { key: 'span-end', label: '', jd: end.value, lng: at(end.value).lng },
  ]
  const points = [...markers.value, ...ends].map((m) => ({ ...m, px: x(at(m.jd).u), py: y(at(m.jd).lat), date: shortDate(m.jd, !m.label), tip: whenTip(m.jd) }))
  const placed: Box[] = [...reserved.value]
  return points.map((m) => {
    const width = Math.max(m.label.length, m.date.length) * 6.4 + 10
    const height = m.label ? 30 : 18
    let best: { box: Box; cost: number } | null = null
    for (const reach of [16, 30, 46, 64]) {
      for (let k = 0; k < 8; k++) {
        // The date at an end of the path sits straight below it, kept within the frame.
        if (!m.label && k > 0) break
        const angle = (k * Math.PI) / 4
        const cx = m.label ? m.px + Math.cos(angle) * (reach + width / 2) * (k % 2 ? 0.75 : 1) : Math.min(Math.max(m.px, PLOT.value.left + width / 2 + 2), PLOT.value.right - width / 2 - 2)
        const cy = m.label ? m.py - Math.sin(angle) * (reach + height / 2) : m.py + reach + height / 2
        const box = { left: cx - width / 2, top: cy - height / 2, right: cx + width / 2, bottom: cy + height / 2 }
        const outside = Math.max(0, PLOT.value.left - box.left) + Math.max(0, box.right - PLOT.value.right) + Math.max(0, PLOT.value.top - box.top) + Math.max(0, box.bottom - PLOT.value.bottom)
        const onPath = path.filter((p) => p.x > box.left - 4 && p.x < box.right + 4 && p.y > box.top - 4 && p.y < box.bottom + 4).length
        const onPoints = points.filter((p) => p.px > box.left - 8 && p.px < box.right + 8 && p.py > box.top - 8 && p.py < box.bottom + 8).length
        const cost = outside * 50 + placed.reduce((sum, other) => sum + overlap(box, other), 0) * 5 + onPath * 40 + onPoints * 400 + reach
        if (!best || cost < best.cost) best = { box, cost }
      }
    }
    const box = best!.box
    placed.push(box)
    const [cx, cy] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2]
    // The leader runs from the point to the nearest part of the label's edge.
    const edge = { x: Math.min(Math.max(m.px, box.left), box.right), y: Math.min(Math.max(m.py, box.top), box.bottom) }
    return { ...m, box, cx, cy, edge }
  })
})

// ---- The moment on show ----

/** Days from the start of the span to the moment on show. */
const day = ref(0)
const jd = computed(() => start.value + day.value)
const now = computed(() => {
  const p = at(jd.value)
  const ahead = aheadOfSun(jd.value)
  const sunU = ahead === null ? null : p.u - ahead
  const f = frame.value
  return {
    ...p,
    x: x(p.u),
    y: y(p.lat),
    phase: phaseAt(jd.value),
    pheno: p.sample?.pheno ?? null,
    ahead,
    /** The Sun, where it is within the chart: it moves along the ecliptic. */
    sun: sunU !== null && sunU > f.uMin && sunU < f.uMax && f.latMin < 0 && f.latMax > 0 ? { x: x(sunU), y: y(0) } : null,
  }
})
/** The speed to a thousandth of a degree, signed; at a station it is `0.000`, never `-0.000`. */
const speedText = computed(() => {
  const value = Math.round(now.value.speed * 1000) / 1000 || 0
  return `${value > 0 ? '+' : ''}${value.toFixed(3)}`
})
const elongation = computed(() => {
  const value = now.value.pheno?.elongation
  if (typeof value !== 'number') return ''
  return `${Math.abs(value).toFixed(1)}° ${value >= 0 ? 'east (evening)' : 'west (morning)'}`
})

/**
 * Where the figures of the moment lie over the drawing, in its own units: the top left
 * corner of the phases and of the orbits, which their labels then keep clear of. Null for
 * the path across the sky and on a narrow drawing, where the figures stand above instead.
 */
const READOUT_WIDTH = 316
const NOTES_WIDTH = 272
/**
 * Which top corners the two boxes take over the phases: one each, unless the hill lies so far
 * to one side that the box there would stand over it and its labels. Both then go to the
 * other side, where there is room for them next to each other.
 */
const boxesSide = computed<'split' | 'left' | 'right'>(() => {
  const c = cycle.value
  if (props.view !== 'phases' || !c || !days.value) return 'split'
  // The hill's two ends in the drawing, as `RetrogradePhases` lays the line of time out.
  const along = (jd: number) => 26 + ((jd - start.value) / days.value) * (W.value - 52)
  const [from, to] = [along((c.shadowStart ?? c.retroStart).jd) - 40, along((c.shadowEnd ?? c.retroEnd).jd) + 40]
  const both = READOUT_WIDTH + NOTES_WIDTH + 24
  const [overLeft, overRight] = [from < 8 + READOUT_WIDTH, to > W.value - 8 - NOTES_WIDTH]
  if (overRight && !overLeft && from >= both) return 'left'
  if (overLeft && !overRight && to <= W.value - both) return 'right'
  return 'split'
})
const readoutBox = computed<Box | null>(() => {
  // The path across the sky keeps its figures above it: every part of that drawing is in use.
  if (W.value < 720 || !props.view || props.view === 'loop') return null
  const rows = 4 + (elongation.value ? 1 : 0) + (now.value.pheno ? 1 : 0) + (now.value.pheno && now.value.pheno.magnitude !== null ? 1 : 0)
  const height = rows * 19 + 12
  // On the right it stands inside the key, which keeps the corner.
  const left = boxesSide.value === 'right' && notesBox.value ? notesBox.value.left - 8 - READOUT_WIDTH : 8
  const top = 6
  return { left, top, right: left + READOUT_WIDTH, bottom: top + height }
})
/** The same corner whatever the moment, so that labels do not shift as it plays. */
const reserved = computed<Box[]>(() => [
  ...(readoutBox.value ? [{ ...readoutBox.value, bottom: Math.max(readoutBox.value.bottom, readoutBox.value.top + 7 * 19 + 12) }] : []),
  ...(notesBox.value ? [notesBox.value] : []),
  ...headBoxes.value,
])

// ---- The settings, laid over the drawing ----

const HEAD_PART = { width: 262, height: 32 }
const OPTIONS_WIDTH = 236
/** Where the speed, the settings and the moment lie in the drawing, for the labels to keep clear of; none where they stand above it. */
const headParts = computed<{ speed: Box; options: Box; moment: Box | null } | null>(() => {
  if (W.value < 720) return null
  const box = (left: number, top: number, width = HEAD_PART.width): Box => ({ left, top, right: left + width, bottom: top + HEAD_PART.height })
  // In the top right corner, one over the other, with the key under them; the figures give the moment already.
  if (readoutBox.value) {
    const left = W.value - 8 - NOTES_WIDTH
    return { speed: box(left, 6, NOTES_WIDTH), options: box(left, 6 + HEAD_PART.height, NOTES_WIDTH), moment: null }
  }
  // In the band over the path's frame: the settings at its right end, the speed before them, the moment in the middle if it fits.
  const top = 8
  const options = box(PLOT.value.right - OPTIONS_WIDTH, top, OPTIONS_WIDTH)
  const speed = box(options.left - 8 - HEAD_PART.width, top)
  const moment = box(W.value / 2 - 110, top, 220)
  return { speed, options, moment: moment.right + 8 <= speed.left ? moment : null }
})
const headBoxes = computed<Box[]>(() => {
  const parts = headParts.value
  return parts ? [parts.speed, parts.options, ...(parts.moment ? [parts.moment] : [])] : []
})
/** The same as styles: the block's own coordinates start above the drawing where figures stand there. */
const headSpots = computed(() => {
  const parts = headParts.value
  if (!parts) return null
  const spot = (box: Box) => ({ left: `${box.left}px`, top: `${box.top + size.above}px`, width: `${box.right - box.left}px` })
  return { speed: spot(parts.speed), options: spot(parts.options), moment: parts.moment ? spot(parts.moment) : null }
})

// ---- What the drawing's colours and marks mean ----

const key = computed(() => {
  const loop = !props.view || props.view === 'loop'
  return [
    { phase: 'pre', text: 'Direct, in the pre-shadow' },
    { phase: 'retro', text: 'Retrograde' },
    { phase: 'post', text: 'Direct, in the post-shadow' },
    ...(props.view !== 'phases' ? [{ phase: 'zone', text: 'The degrees passed three times' }] : []),
    ...(loop ? [{ phase: 'day', text: `${dayDots.value.step === 1 ? 'Each day' : `Every ${dayDots.value.step} days`}, at 00:00 UTC` }] : []),
  ]
})
/** Whether the orbits are drawn out of scale, as the drawing itself decides. */
const squeezed = computed(() => Math.max(...helioPath.value.map((p) => p.dist * Math.cos((p.lat * Math.PI) / 180)), 0) > SQUEEZED_BEYOND)
const explanation = computed(() => {
  if (props.view === 'phases') return 'The height of the hill stands for the phase alone. Dates are UTC; a small dot is a change of sign.'
  if (props.view === 'orbits')
    return (
      `Seen from north of the ecliptic, the signs running anticlockwise from 0° Aries on the right. Distances from the Sun are ${squeezed.value ? "drawn by their square roots, so that the Earth's orbit can be seen" : 'to scale'}. ` +
      `The mark on the ring is where ${props.name} is seen from the Earth${squeezed.value ? '' : ': the dashed line to it from the Sun runs beside the line of sight'}. The zodiac itself lies far beyond the drawing.`
    )
  return 'East is on the left, as in the sky seen from the northern hemisphere. Click a label to show its moment.'
})
/**
 * Where the key lies over the drawing, with the explanation in the tooltip of an info icon at
 * its top right: the top right corner of the phases and of the orbits, where there is room
 * beside what is drawn. Null elsewhere: both are then in the tooltip of a button among the
 * controls.
 */
const notesBox = computed<Box | null>(() => {
  const width = NOTES_WIDTH
  const room = props.view === 'orbits' ? (W.value - size.height) / 2 >= width + 16 : props.view === 'phases' && W.value >= 980
  if (!room) return null
  const height = key.value.length * 18 + 19
  // In the right corner it stands under the speed and the settings.
  const top = boxesSide.value !== 'left' && W.value >= 720 ? 6 + 2 * HEAD_PART.height + 4 : 6
  // On the left it stands inside the figures, which keep the corner.
  const left = boxesSide.value === 'left' ? 8 + READOUT_WIDTH + 8 : W.value - width - 8
  return { left, top, right: left + width, bottom: top + height }
})

// ---- The line of the span ----

/**
 * Under the path across the sky the line runs from right to left, as the body does there
 * while it is direct; under the other drawings time runs from left to right.
 */
const backward = computed(() => !props.view || props.view === 'loop')
function lineX(d: number) {
  const along = (days.value ? d / days.value : 0) * (LINE.value.right - LINE.value.left)
  return backward.value ? LINE.value.right - along : LINE.value.left + along
}
const bands = computed(() => {
  const c = cycle.value
  if (!c) return []
  const clip = (at: number | undefined, fallback: number) => lineX(Math.min(Math.max((at ?? fallback) - start.value, 0), days.value))
  return [
    { phase: 'pre', from: clip(c.shadowStart?.jd, c.retroStart.jd), to: clip(c.retroStart.jd, 0) },
    { phase: 'retro', from: clip(c.retroStart.jd, 0), to: clip(c.retroEnd.jd, 0) },
    { phase: 'post', from: clip(c.retroEnd.jd, 0), to: clip(c.shadowEnd?.jd, c.retroEnd.jd) },
  ]
    .filter((b) => b.to !== b.from)
    .map((b) => ({ ...b, from: Math.min(b.from, b.to), to: Math.max(b.from, b.to) }))
})
/** The first day of each month in the span. */
const monthTicks = computed(() => monthStarts(start.value, end.value, Math.floor((LINE.value.right - LINE.value.left) / 76)).map((m) => ({ x: lineX(m.jd - start.value), label: m.label })))

/** The heliocentric samples of the body and the Earth over the span drawn, for the orbits. */
const helioPath = computed(() => track.value.flatMap((p) => (p.helio ? [{ jd: p.jd, ...p.helio }] : [])))
const helioEarth = computed(() =>
  (props.bodies.find((b) => b.key === 'ea')?.items ?? []).flatMap((p) => (p.helio && p.jd >= start.value - 1e-6 && p.jd <= end.value + 1e-6 ? [{ jd: p.jd, ...p.helio }] : [])),
)

// Playing: days of the span per second of the clock.
const speed = ref(4)
const playing = ref(wasPlaying ?? (typeof matchMedia !== 'function' || !matchMedia('(prefers-reduced-motion: reduce)').matches))
watch(playing, (on) => (wasPlaying = on))
let frameId = 0
let last: number | null = null
/** Set once the next retrograde is asked for at the end of a span, until it comes. */
let advancing = false

function tick(time: number) {
  if (last !== null && days.value && !advancing) {
    day.value += ((time - last) / 1000) * speed.value
    if (day.value > days.value) {
      if (repeat.value) day.value = 0
      else {
        // The span rests at its end while the next retrograde is fetched.
        day.value = days.value
        advancing = true
        emit('next')
      }
    }
  }
  last = time
  frameId = requestAnimationFrame(tick)
}
watch(
  () => playing.value && props.active && days.value > 0,
  (run) => {
    cancelAnimationFrame(frameId)
    last = null
    if (run) frameId = requestAnimationFrame(tick)
  },
  { immediate: true },
)
let keptJd: number | null = null
watch(zoom, () => (keptJd = jd.value), { flush: 'sync' })
// Another span starts from its beginning, at a pace that plays it through in about fifteen seconds.
watch(
  [start, end],
  () => {
    // Zooming in or out keeps the moment on show where the new span holds it.
    day.value = keptJd === null ? 0 : Math.max(0, Math.min(days.value, keptJd - start.value))
    keptJd = null
    advancing = false
    speed.value = Math.min(Math.max(Math.round(days.value / 15), 1), 30)
  },
  { immediate: true },
)
onBeforeUnmount(() => cancelAnimationFrame(frameId))

// The line of the span can be dragged along, which stops the playing.
const line = ref<SVGSVGElement | null>(null)
let dragging = false
function seek(event: PointerEvent) {
  const box = line.value?.getBoundingClientRect()
  if (!box) return
  const at = ((event.clientX - box.left) / box.width) * W.value
  const along = (backward.value ? LINE.value.right - at : at - LINE.value.left) / (LINE.value.right - LINE.value.left)
  day.value = Math.max(0, Math.min(days.value, along * days.value))
}
function onDown(event: PointerEvent) {
  dragging = true
  playing.value = false
  line.value?.setPointerCapture(event.pointerId)
  seek(event)
}
function onMove(event: PointerEvent) {
  if (dragging) seek(event)
}
function onKey(event: KeyboardEvent) {
  // The arrow moves the handle the way it points, whichever way time runs along the line.
  const way = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
  if (!way) return
  const step = backward.value ? -way : way
  event.preventDefault()
  playing.value = false
  day.value = Math.max(0, Math.min(days.value, day.value + step * (event.shiftKey ? 5 : 0.25)))
}
/** Shows the moment of an event. */
function show(marker: Marker) {
  playing.value = false
  day.value = Math.max(0, Math.min(days.value, marker.jd - start.value))
}
</script>

<template>
  <div v-if="cycle && track.length > 1" ref="root" class="retro-loop">

    <div ref="chart" class="retro-loop-view">
    <!-- The moment in figures: a small table in the drawing's top left corner, or above it where there is no room. -->
    <dl ref="readout" class="retro-loop-readout" :class="{ 'is-over': readoutBox }" :style="readoutBox ? { left: `${readoutBox.left}px`, top: `${readoutBox.top}px`, width: `${readoutBox.right - readoutBox.left}px` } : undefined">
      <div><dt>Time</dt><dd><UtcTime :value="jd" /></dd></div>
      <div><dt>Longitude</dt><dd><DegreeValue :value="now.lng" /></dd></div>
      <div><dt>Latitude</dt><dd>{{ now.lat > 0 ? '+' : '' }}{{ round(now.lat, 2) }}°</dd></div>
      <div><dt>Speed</dt><dd>{{ speedText }}° / day <span :class="`retro-loop-phase is-${now.phase}`">{{ PHASE_LABELS[now.phase].toLowerCase() }}</span></dd></div>
      <div v-if="elongation"><dt>Elongation</dt><dd>{{ elongation }}</dd></div>
      <div v-if="now.pheno"><dt>Illuminated</dt><dd>{{ (now.pheno.illuminated * 100).toFixed(1) }}%</dd></div>
      <div v-if="now.pheno && now.pheno.magnitude !== null"><dt>Magnitude</dt><dd>{{ now.pheno.magnitude > 0 ? '+' : '' }}{{ round(now.pheno.magnitude, 1) }}</dd></div>
    </dl>
    <div v-if="notesBox" class="retro-loop-notes" :style="{ left: `${notesBox.left}px`, top: `${notesBox.top}px`, width: `${notesBox.right - notesBox.left}px` }">
      <InfoNote>{{ explanation }}</InfoNote>
      <ul class="retro-loop-legend is-listed"><li v-for="item in key" :key="item.phase" :class="`is-${item.phase}`">{{ item.text }}</li></ul>
    </div>
    <!-- The moment on show and the speed: laid over the drawing, or above it where there is no room. -->
    <div ref="head" class="retro-loop-head" :class="{ 'is-over': headSpots }">
      <strong v-if="headSpots?.moment" class="retro-loop-moment" :style="headSpots?.moment"><UtcTime :value="jd" /></strong>
      <label class="retro-loop-speed" :style="headSpots?.speed">
        Speed
        <input v-model.number="speed" type="range" min="1" max="30" aria-label="Days of the span played each second" />
        <span class="retro-loop-speed-value">{{ speed }} d / s</span>
      </label>
      <span class="retro-loop-options" :style="headSpots?.options">
        <b-checkbox v-model="repeat" size="is-small" class="retro-loop-repeat" title="Play this retrograde again at its end, rather than going on to the next one">Repeat</b-checkbox>
        <b-button size="is-small" :icon-left="zoom ? 'magnify-minus-outline' : 'magnify-plus-outline'" :title="zoom ? 'Show the whole span, from one fastest direct motion to the next' : 'Show only the retrograde and its shadows'" @click="zoom = !zoom">{{ zoom ? 'Zoom out' : 'Zoom in' }}</b-button>
        <b-tooltip v-if="!notesBox" class="retro-loop-info" position="is-top" multilined>
          <b-button size="is-small" icon-left="information-outline" aria-label="What the drawing shows" />
          <template #content>
            <ul class="retro-loop-legend is-listed"><li v-for="item in key" :key="item.phase" :class="`is-${item.phase}`">{{ item.text }}</li></ul>
            <p class="retro-loop-explanation">{{ explanation }}</p>
          </template>
        </b-tooltip>
        <FullscreenToggle :active="!!fullscreen" @toggle="$emit('toggle-fullscreen')" />
      </span>
    </div>
    <RetrogradePhases v-if="view === 'phases'" :width="W" :height="size.height" :body="body" :name="name" :start="start" :end="end" :jd="jd" :phase="now.phase" :cycle="cycle" :markers="markers" :track="track" :when-tip="whenTip" :reserved="reserved" @show="show" />
    <RetrogradeOrbits v-else-if="view === 'orbits' && helioPath.length > 1 && helioEarth.length > 1" :width="W" :height="size.height" :body="body" :name="name" :jd="jd" :phase="now.phase" :lng="now.lng" :cycle="cycle" :markers="markers" :path="helioPath" :earth="helioEarth" :phase-at="phaseAt" />
    <div v-else class="retro-loop-stage">
    <svg class="retro-loop-chart" :viewBox="CHART_BOX" :height="size.height" role="img" :aria-label="`The path of ${name} through its retrograde: ecliptic longitude against latitude`">
      <rect v-if="zone" class="retro-loop-zone" :x="zone.x" :y="PLOT.top" :width="zone.width" :height="PLOT.bottom - PLOT.top" />
      <g v-for="tick in lngTicks" :key="`x${tick.x}`">
        <line class="retro-loop-grid" :class="{ 'is-sign-edge': tick.edge }" :x1="tick.x" :x2="tick.x" :y1="PLOT.top" :y2="PLOT.bottom" />
        <text class="retro-loop-label" :x="tick.x" :y="PLOT.bottom + 14"><GlyphText svg :text="tick.label" /></text>
      </g>
      <g v-for="tick in latTicks" :key="`y${tick.y}`">
        <line class="retro-loop-grid" :class="{ 'is-ecliptic': tick.ecliptic }" :x1="PLOT.left" :x2="PLOT.right" :y1="tick.y" :y2="tick.y" />
        <text class="retro-loop-label is-end" :x="PLOT.left - 6" :y="tick.y">{{ tick.label }}</text>
      </g>
      <rect class="retro-loop-frame" :x="PLOT.left" :y="PLOT.top" :width="PLOT.right - PLOT.left" :height="PLOT.bottom - PLOT.top" />
      <text class="retro-loop-label" :x="(PLOT.left + PLOT.right) / 2" :y="PLOT.bottom + 36">
        Ecliptic longitude (geocentric, tropical), east on the left · latitude drawn {{ stretch >= 1.15 ? `${stretch.toFixed(1)} times taller` : 'to the same scale' }}
      </text>
      <text class="retro-loop-label" :transform="`translate(14 ${(PLOT.top + PLOT.bottom) / 2}) rotate(-90)`">Ecliptic latitude</text>

      <g v-for="(part, i) in stretches" :key="i" class="retro-loop-stretch" :class="`is-${part.phase}`">
        <polyline class="retro-loop-path" :points="part.points" />
        <path class="retro-loop-arrow" d="M5 0L-4 -4L-4 4Z" :transform="part.arrow" />
      </g>
      <circle v-for="(dot, i) in dayDots.dots" :key="`d${i}`" class="retro-loop-day" :cx="dot.x" :cy="dot.y" r="1.5" />

      <g v-for="m in callouts" :key="m.key" class="retro-loop-callout" :class="`is-${m.key}`">
        <line class="retro-loop-leader" :x1="m.px" :y1="m.py" :x2="m.edge.x" :y2="m.edge.y" />
        <rect class="retro-loop-callout-box" :x="m.box.left" :y="m.box.top" :width="m.box.right - m.box.left" :height="m.box.bottom - m.box.top" rx="3" />
        <text v-if="m.label" class="retro-loop-callout-name" :x="m.cx" :y="m.cy - 7">{{ m.label }}</text>
        <text class="retro-loop-callout-date" :x="m.cx" :y="m.label ? m.cy + 7 : m.cy">{{ m.date }}</text>
        <circle class="retro-loop-event" :cx="m.px" :cy="m.py" r="4.5" />
      </g>

      <circle v-if="now.sun" class="retro-loop-sun" :cx="now.sun.x" :cy="now.sun.y" r="8"><title>The Sun</title></circle>
      <g class="retro-loop-body" :class="`is-${now.phase}`" :transform="`translate(${now.x} ${now.y})`">
        <circle r="10" />
        <text><tspan :class="bodyGlyphClass(body)">{{ bodySymbol(body) || name.slice(0, 2) }}</tspan></text>
      </g>
    </svg>
    <!-- Tooltips over the drawing's labels: a unit of the drawing is a pixel, so they sit by its numbers. -->
    <b-tooltip
      v-for="m in callouts"
      :key="`t${m.key}`"
      :label="m.tip"
      position="is-top"
      class="retro-loop-tip is-moment"
      :style="{ left: `${m.box.left}px`, top: `${m.box.top}px`, width: `${m.box.right - m.box.left}px`, height: `${m.box.bottom - m.box.top}px` }"
    ><span role="button" :aria-label="`${m.label || (m.key === 'span-start' ? 'Start of the path' : 'End of the path')}, ${m.date}: show this moment`" @click="show(m)"></span></b-tooltip>
    <b-tooltip
      v-for="tick in lngTicks"
      :key="`t${tick.x}`"
      :label="tick.tip"
      position="is-top"
      class="retro-loop-tip"
      :style="{ left: `${tick.x - 26}px`, top: `${PLOT.bottom + 4}px`, width: '52px', height: '20px' }"
    ><span></span></b-tooltip>
    </div>
    </div>

    <svg
      ref="line"
      class="retro-loop-chart is-line"
      :viewBox="LINE_BOX"
      role="img"
      :aria-label="`The ${Math.round(days)} days of the span, with the shadows and the retrograde`"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="dragging = false"
      @pointercancel="dragging = false"
    >
      <line class="retro-loop-line" :x1="LINE.left" :x2="LINE.right" :y1="LINE.y" :y2="LINE.y" />
      <line v-for="band in bands" :key="band.phase" class="retro-loop-line" :class="`is-${band.phase}`" :x1="band.from" :x2="band.to" :y1="LINE.y" :y2="LINE.y" />
      <g v-for="(tick, i) in monthTicks" :key="i">
        <line class="retro-loop-grid" :x1="tick.x" :x2="tick.x" :y1="LINE.y + 6" :y2="LINE.y + 12" />
        <text class="retro-loop-label" :x="tick.x" :y="LINE.y + 22">{{ tick.label }}</text>
      </g>
      <circle v-for="m in markers" :key="m.key" class="retro-loop-event" :cx="lineX(m.jd - start)" :cy="LINE.y" r="3.5" />
      <circle
        class="retro-loop-handle"
        :cx="lineX(day)"
        :cy="LINE.y"
        r="8"
        tabindex="0"
        role="slider"
        aria-label="Moment shown"
        :aria-valuemin="0"
        :aria-valuemax="Math.round(days)"
        :aria-valuenow="Math.round(day)"
        :aria-valuetext="shortDate(jd, true)"
        @keydown="onKey"
      />
    </svg>

    <div ref="controls" class="retro-loop-controls">
      <span class="retro-loop-edge">{{ backward ? 'End date' : 'Start date' }}: <strong><UtcTime :value="backward ? end : start" /></strong></span>
      <span class="retro-loop-transport">
        <button type="button" :aria-label="`The retrograde of ${name} before this one`" @click="$emit('previous')"><b-icon icon="skip-previous" /><small>Previous</small></button>
        <button type="button" :aria-pressed="playing" @click="playing = !playing"><b-icon :icon="playing ? 'pause' : 'play'" /><small>{{ playing ? 'Pause' : 'Play' }}</small></button>
        <button type="button" :aria-label="`The retrograde of ${name} after this one`" @click="$emit('next')"><b-icon icon="skip-next" /><small>Next</small></button>
      </span>
      <span class="retro-loop-edge is-end">{{ backward ? 'Start date' : 'End date' }}: <strong><UtcTime :value="backward ? start : end" /></strong></span>
    </div>

    <b-table class="retro-loop-events jd-table" :data="markers" narrowed striped @click="show">
      <b-table-column field="label" label="Event" v-slot="row"><span class="retro-loop-event-name" :class="`is-${row.row.key}`">{{ row.row.label }}</span></b-table-column>
      <b-table-column field="jd" label="When" v-slot="row"><UtcTime :value="row.row.jd" /></b-table-column>
      <b-table-column field="lng" label="Longitude" v-slot="row"><DegreeValue :value="row.row.lng" /></b-table-column>
    </b-table>
  </div>
  <p v-else class="retro-loop-none">No retrograde of {{ name }} falls within this span.</p>
</template>
