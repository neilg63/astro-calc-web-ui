<script setup lang="ts">
import { computed } from 'vue'
import { formatLongitudeTooltip, signDmsParts } from '../lib/degrees'
import { bodyGlyphClass } from '../lib/glyphs'
import { bodySymbol } from '../lib/bodies'
import { monthStarts, shortDate, type RetrogradeCycle, type RetrogradeMarker, type RetrogradePhase } from '../lib/retrogradeSamples'
import GlyphText from './GlyphText.vue'

/**
 * A retrograde along a line of time, as a horoscope column draws it: the shadows and the
 * retrograde rise as a hill over the line, and the dates that matter stand on it — the ends
 * of the shadow, the stations, the meeting with the Sun and each change of sign.
 *
 * It draws what `RetrogradeLoop` hands it; the hill's height means nothing but the phase.
 */
const props = defineProps<{
  width: number
  height: number
  body: string
  name: string
  /** The span drawn, and the moment on show, as Julian Days. */
  start: number
  end: number
  jd: number
  phase: RetrogradePhase
  cycle: RetrogradeCycle
  markers: RetrogradeMarker[]
  /** The body's samples, with its longitude unwrapped as `u`. */
  track: { jd: number; u: number }[]
  /** Corners of the drawing that the labels keep clear of, where something lies over them. */
  reserved?: { left: number; top: number; right: number; bottom: number }[]
  /** A moment for a tooltip. */
  whenTip: (jd: number) => string
}>()
const emit = defineEmits<{ show: [marker: RetrogradeMarker] }>()

const LEFT = 26
const right = computed(() => props.width - 26)
/** The line of time, with the months named beneath it. */
const baseY = computed(() => props.height - 44)
/** The hill is as tall as leaves room above it for the labels. */
const hillHeight = computed(() => Math.max(50, Math.min(props.height * 0.42, baseY.value - 150)))
const x = (jd: number) => LEFT + ((jd - props.start) / Math.max(props.end - props.start, 1e-9)) * (right.value - LEFT)

const hillFrom = computed(() => (props.cycle.shadowStart ?? props.cycle.retroStart).jd)
const hillTo = computed(() => (props.cycle.shadowEnd ?? props.cycle.retroEnd).jd)
/** The top of the hill at a moment: the line itself outside the shadows. */
function curveY(jd: number): number {
  const [from, to] = [hillFrom.value, hillTo.value]
  if (jd <= from || jd >= to) return baseY.value
  return baseY.value - hillHeight.value * Math.sin((Math.PI * (jd - from)) / (to - from)) ** 0.7
}

/** The hill in three parts: the shadow before, the retrograde and the shadow after. */
const areas = computed(() => {
  const c = props.cycle
  const parts: { phase: RetrogradePhase; from: number; to: number; text: string }[] = [
    { phase: 'pre', from: hillFrom.value, to: c.retroStart.jd, text: 'SHADOW' },
    { phase: 'retro', from: c.retroStart.jd, to: c.retroEnd.jd, text: 'RETROGRADE' },
    { phase: 'post', from: c.retroEnd.jd, to: hillTo.value, text: 'SHADOW' },
  ]
  return parts
    .map((part) => ({ ...part, from: Math.max(part.from, props.start), to: Math.min(part.to, props.end) }))
    .filter((part) => part.to > part.from)
    .map((part) => {
      const steps = 24
      const top = Array.from({ length: steps + 1 }, (_, i) => part.from + ((part.to - part.from) * i) / steps).map((jd) => `${x(jd).toFixed(1)},${curveY(jd).toFixed(1)}`)
      const [x0, x1] = [x(part.from), x(part.to)]
      const room = x1 - x0
      return {
        ...part,
        points: [`${x0.toFixed(1)},${baseY.value}`, ...top, `${x1.toFixed(1)},${baseY.value}`].join(' '),
        // The part is named where its name fits.
        label: room > part.text.length * 9 + 12 ? { x: (x0 + x1) / 2, y: baseY.value - 14 } : null,
        arrow: part.phase === 'retro' && room > 150 ? { x0: (x0 + x1) / 2 - 55, x1: (x0 + x1) / 2 + 55, y: baseY.value - 34 } : null,
      }
    })
})

const months = computed(() => monthStarts(props.start, props.end, Math.floor((right.value - LEFT) / 76)).map((m) => ({ ...m, x: x(m.jd) })))

/** The sign's symbol as text, not as an emoji. */
const signSymbol = (lng: number) => `${signDmsParts(lng).symbol}︎`
const symbol = computed(() => bodySymbol(props.body) || props.name.slice(0, 2))

/** Each change of sign: between two samples whose longitudes lie in different signs. */
const ingresses = computed<RetrogradeMarker[]>(() => {
  const list: RetrogradeMarker[] = []
  for (let i = 1; i < props.track.length; i++) {
    const [a, b] = [props.track[i - 1]!, props.track[i]!]
    const [from, to] = [Math.floor(a.u / 30), Math.floor(b.u / 30)]
    if (from === to) continue
    // Forward the body enters the higher sign at its start, backward the lower one at its end.
    const edge = Math.max(from, to) * 30
    const jd = a.jd + ((edge - a.u) / (b.u - a.u)) * (b.jd - a.jd)
    // Going back it is a hair inside the sign below, so that it is named for that one.
    const lng = (((to > from ? edge : edge - 0.001) % 360) + 360) % 360
    list.push({ key: `ingress-${i}`, label: '', jd, lng })
  }
  return list
})

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}
const LINE_HEIGHT = 14

/**
 * The dates on the hill, each with its label straight above it where there is room: a label
 * that would cover another, or the hill, is lifted until it is clear. The stations and their
 * like are placed first; a change of sign that finds no room keeps its dot alone.
 */
const labels = computed(() => {
  const events = [
    ...props.markers.map((m) => ({ ...m, ingress: false, lines: [m.label.toUpperCase(), `${signDmsParts(m.lng).deg}° ${signSymbol(m.lng)}`, shortDate(m.jd).toUpperCase()] })),
    ...ingresses.value.map((m) => ({ ...m, ingress: true, lines: [`${symbol.value} ${signSymbol(m.lng)}`, shortDate(m.jd).toUpperCase()] })),
  ]
  const placed: Box[] = [...(props.reserved ?? [])]
  const clear = (box: Box) => {
    if (placed.some((p) => box.left < p.right + 4 && box.right > p.left - 4 && box.top < p.bottom + 2 && box.bottom > p.top - 2)) return false
    // The hill under the label, from one side of it to the other.
    for (let at = box.left; at <= box.right; at += 6) {
      const jd = props.start + ((at - LEFT) / (right.value - LEFT)) * (props.end - props.start)
      if (curveY(jd) < box.bottom + 5) return false
    }
    return true
  }
  return events.map((event) => {
    const [px, py] = [x(event.jd), curveY(event.jd)]
    const width = Math.max(...event.lines.map((line) => line.length)) * 6.6 + 10
    const height = event.lines.length * LINE_HEIGHT + 4
    const cx = Math.min(Math.max(px, LEFT + width / 2 - 20), right.value - width / 2 + 20)
    let box: Box | null = null
    for (let bottom = py - 14; bottom - height >= 2; bottom -= 8) {
      const tried = { left: cx - width / 2, top: bottom - height, right: cx + width / 2, bottom }
      if (clear(tried)) {
        box = tried
        break
      }
    }
    // A station is named even where nothing is clear: at the top, over what is there.
    if (!box && !event.ingress) box = { left: cx - width / 2, top: 2, right: cx + width / 2, bottom: 2 + height }
    if (box) placed.push(box)
    return {
      ...event,
      px,
      py,
      box,
      cx,
      tip: `${props.whenTip(event.jd)} · ${formatLongitudeTooltip(event.lng)}`,
    }
  })
})

const now = computed(() => ({ x: x(props.jd), y: curveY(props.jd) }))
</script>

<template>
  <div class="retro-loop-stage">
    <svg class="retro-loop-chart retro-phases" :viewBox="`0 0 ${width} ${height}`" :height="height" role="img" :aria-label="`The retrograde of ${name} along a line of time, with its shadows, stations and changes of sign`">
      <polygon v-for="area in areas" :key="area.phase" class="retro-phases-area" :class="`is-${area.phase}`" :points="area.points" />
      <rect class="retro-phases-base" :x="LEFT" :y="baseY - 3" :width="right - LEFT" height="6" rx="3" />
      <template v-for="area in areas" :key="`n${area.phase}`">
        <text v-if="area.label" class="retro-phases-name" :class="`is-${area.phase}`" :x="area.label.x" :y="area.label.y">{{ area.text }}</text>
        <!-- The retrograde runs back through the signs as time runs on. -->
        <path v-if="area.arrow" class="retro-phases-arrow" :d="`M${area.arrow.x0} ${area.arrow.y}H${area.arrow.x1}m-7 -4l7 4l-7 4`" />
      </template>
      <g v-for="(month, i) in months" :key="`m${i}`">
        <line class="retro-loop-grid" :x1="month.x" :x2="month.x" :y1="baseY + 8" :y2="baseY + 16" />
        <text class="retro-loop-label" :x="month.x" :y="baseY + 28">{{ month.label }}</text>
      </g>

      <g v-for="event in labels" :key="event.key" class="retro-phases-event" :class="{ 'is-ingress': event.ingress }">
        <template v-if="event.box">
          <line class="retro-loop-leader" :x1="event.px" :y1="event.py - 5" :x2="event.px" :y2="event.box.bottom" />
          <text v-for="(line, n) in event.lines" :key="n" :class="n === event.lines.length - 1 ? 'retro-phases-date' : n === 0 && !event.ingress ? 'retro-phases-what' : 'retro-phases-where'" :x="event.cx" :y="event.box.top + 2 + LINE_HEIGHT * (n + 0.5)">
            <tspan v-if="n === 0 && event.ingress" :class="bodyGlyphClass(body)">{{ symbol }}</tspan>
            <GlyphText svg :text="n === 0 && event.ingress ? ` ${signSymbol(event.lng)}` : line" />
          </text>
        </template>
        <circle class="retro-loop-event" :cx="event.px" :cy="event.py" :r="event.ingress ? 3.5 : 4.5" />
      </g>

      <line class="retro-phases-now" :x1="now.x" :x2="now.x" :y1="now.y" :y2="baseY" />
      <g class="retro-loop-body" :class="`is-${phase}`" :transform="`translate(${now.x} ${now.y})`">
        <circle r="10" />
        <text><tspan :class="bodyGlyphClass(body)">{{ symbol }}</tspan></text>
      </g>
    </svg>
    <template v-for="event in labels" :key="`t${event.key}`">
      <b-tooltip
        v-if="event.box"
        :label="event.tip"
        position="is-top"
        class="retro-loop-tip is-moment"
        :style="{ left: `${event.box.left}px`, top: `${event.box.top}px`, width: `${event.box.right - event.box.left}px`, height: `${event.box.bottom - event.box.top}px` }"
      ><span role="button" :aria-label="`${event.label || 'Change of sign'}, ${shortDate(event.jd, true)}: show this moment`" @click="emit('show', event)"></span></b-tooltip>
    </template>
  </div>
</template>
