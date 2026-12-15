<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { AspectMatch } from '../api/types'
import { aspectName } from '../lib/aspects'
import { bodySymbol } from '../lib/bodies'
import { ZODIAC_SIGNS, formatFullDms, formatSignDms } from '../lib/degrees'
import { round, roundSigned } from '../lib/format'
import { useFullscreen } from '../lib/fullscreen'
import { bodyGlyphClass, signGlyphClass } from '../lib/glyphs'
import { boxesOverlap, corners, lineCrosses, setApart, wheelPoint, type Box, type Point } from '../lib/wheel'
import FullscreenToggle from './FullscreenToggle.vue'

/**
 * The aspects of one chart on a zodiac wheel. The signs and bodies keep to a narrow rim, and
 * the disc inside is left to the aspect lines, each labelled with its name and its
 * divergence from the exact angle.
 *
 * One unit of the drawing is one pixel, so on a larger screen the disc grows and the text
 * does not. The zodiac is fixed, 0° Aries on the left, as on the Planet Timeline's wheel.
 */
const props = defineProps<{
  bodies: { key: string; lng: number }[]
  aspects: AspectMatch[]
  /** Display name of a body, for tooltips. */
  nameOf: (key: string) => string
  /** False away from the Earth: longitudes are then labelled round the whole circle, not by sign. */
  terrestrial?: boolean
}>()

type Kind = 'conjunction' | 'soft' | 'hard' | 'minor'
const KINDS: { kind: Kind; label: string }[] = [
  { kind: 'conjunction', label: 'Conjunction' },
  { kind: 'soft', label: 'Trine / sextile (soft)' },
  { kind: 'hard', label: 'Square / opposition (hard)' },
  { kind: 'minor', label: 'Other aspects' },
]

function kindOf(angle: number): Kind {
  if (angle === 0) return 'conjunction'
  if (angle === 60 || angle === 120) return 'soft'
  return angle === 90 || angle === 180 ? 'hard' : 'minor'
}

/** The least side of the drawing where the page is wide enough, however little height is left below the form. */
const MIN_SIDE = 640
/** Height kept for the legend under the drawing. */
const LEGEND_HEIGHT = 56
const LABEL_SIZE = 11
/** Space a body's symbol and degrees need along the rim. */
const BODY_WIDTH = 25

const root = ref<HTMLElement | null>(null)
const fullscreen = useFullscreen(root)
const side = ref(MIN_SIDE)

function measure() {
  const el = root.value
  if (!el?.clientWidth) return
  if (fullscreen.active.value) {
    const style = getComputedStyle(el)
    const width = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    const height = el.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - LEGEND_HEIGHT
    side.value = Math.max(280, Math.min(width, height))
    return
  }
  const top = el.getBoundingClientRect().top + window.scrollY
  side.value = Math.max(280, Math.min(el.clientWidth, Math.max(MIN_SIDE, window.innerHeight - top - LEGEND_HEIGHT)))
}

let observer: ResizeObserver | null = null
onMounted(() => {
  measure()
  observer = new ResizeObserver(measure)
  observer.observe(root.value!)
  window.addEventListener('resize', measure)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  window.removeEventListener('resize', measure)
})
watch(fullscreen.active, () => nextTick(measure))

const centre = computed(() => side.value / 2)
/** The radii, from the rim inwards: everything outside `disc` takes the same width at any size. */
const radii = computed(() => {
  const outer = centre.value - 2
  const signs = outer - 24
  return { outer, signs, sign: outer - 12, glyph: signs - 19, degree: signs - 38, disc: signs - 51 }
})
const point = (lng: number, r: number) => wheelPoint(lng, r, centre.value, centre.value)

const signs = computed(() =>
  ZODIAC_SIGNS.map((sign, i) => ({ ...sign, start: i * 30, from: point(i * 30, radii.value.signs), to: point(i * 30, radii.value.outer), at: point(i * 30 + 15, radii.value.sign) })),
)
const ticks = computed(() =>
  Array.from({ length: 72 }, (_, i) => i * 5)
    .filter((deg) => deg % 30 !== 0)
    .map((deg) => ({ deg, from: point(deg, radii.value.signs), to: point(deg, radii.value.signs - (deg % 10 === 0 ? 6 : 3)) })),
)

const placed = computed(() => {
  const list = props.bodies.map((b) => ({ ...b, shown: b.lng }))
  setApart(list, (BODY_WIDTH / radii.value.degree) * (180 / Math.PI))
  return list.map((b) => ({
    ...b,
    mark: [point(b.lng, radii.value.signs), point(b.lng, radii.value.signs - 7)] as const,
    glyph: point(b.shown, radii.value.glyph),
    degree: point(b.shown, radii.value.degree),
    dot: point(b.lng, radii.value.disc),
    degrees: `${Math.floor(props.terrestrial === false ? b.lng : b.lng % 30)}°`,
    title: `${props.nameOf(b.key)}: ${props.terrestrial === false ? formatFullDms(b.lng) : formatSignDms(b.lng)}`,
  }))
})

interface Line {
  id: string
  a: string
  b: string
  kind: Kind
  from: Point
  to: Point
  width: number
  text: string
  title: string
}

const lines = computed<Line[]>(() => {
  const at = new Map(placed.value.map((b) => [b.key, b.dot]))
  return props.aspects.flatMap((m) => {
    const from = at.get(m.a)
    const to = at.get(m.b)
    if (!from || !to) return []
    const name = aspectName(m.aspect)
    const divergence = m.separation - m.aspect
    return {
      id: `${m.a}-${m.b}-${m.aspect}`,
      a: m.a,
      b: m.b,
      kind: kindOf(m.aspect),
      from,
      to,
      // Thicker the nearer it is to exact.
      width: 0.8 + 1.2 * (m.orb > 0 ? Math.max(0, 1 - Math.abs(divergence) / m.orb) : 1),
      text: `${name} ${roundSigned(divergence, 2)}°`,
      title: `${props.nameOf(m.a)} ${name} ${props.nameOf(m.b)}: ${round(m.separation, 3)}° apart, ${roundSigned(divergence, 3)}° from exact (orb ${round(m.orb, 1)}°)`,
    }
  })
})

/** A place for a label, with where its lead starts and ends if it stands off its line. */
interface Place extends Box {
  lead?: [Point, Point]
}

/** Widths of the labels, as the browser draws them. */
const pen = document.createElement('canvas').getContext('2d')
function textWidth(text: string): number {
  if (!pen) return text.length * LABEL_SIZE * 0.56
  pen.font = `${LABEL_SIZE}px ${getComputedStyle(document.body).fontFamily}`
  return pen.measureText(text).width
}

/** A direction turned half round where text along it would be upside down. */
function upright(angle: number): number {
  if (angle > Math.PI / 2) return angle - Math.PI
  return angle <= -Math.PI / 2 ? angle + Math.PI : angle
}

/**
 * Where a line's label may go, the best place first: along the line from its middle outwards.
 * A line too short to carry its label, as a conjunction's is, has it run inwards from its
 * middle like a spoke, turned aside or set further in where others crowd it, on a lead.
 */
function places(line: Line): Place[] {
  const { from, to } = line
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const hw = textWidth(line.text) / 2 + 3
  const hh = LABEL_SIZE / 2 + 2
  const angle = upright(Math.atan2(to.y - from.y, to.x - from.x))
  const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  const box = (p: Point): Place => ({ ...p, hw, hh, angle })
  const c = centre.value

  const spare = length / 2 - hw - 6
  if (spare >= 0) {
    const out = [box(middle)]
    for (let d = 6; d <= spare; d += 6) {
      for (const way of [d, -d]) {
        const t = 0.5 + way / length
        out.push(box({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }))
      }
    }
    return out
  }
  const inwards = Math.atan2(c - middle.y, c - middle.x)
  const off = (way: number, d: number): Point => ({ x: middle.x + Math.cos(way) * d, y: middle.y + Math.sin(way) * d })
  const turns = [0, 12, -12, 24, -24, 36, -36, 48, -48].map((deg) => inwards + (deg * Math.PI) / 180)
  return Array.from({ length: 12 }, (_, i) => 10 + i * 12)
    .flatMap((start) => turns.map((way): Place => ({ ...off(way, start + hw), hw, hh, angle: upright(way), lead: [middle, off(way, start)] })))
    .filter((b) => corners(b).every((p) => Math.hypot(p.x - c, p.y - c) < radii.value.disc - 1))
}

/**
 * A place for each label where it covers no other label and as few lines as possible. The
 * lines with the fewest places choose first; when one finds none, it goes first in another
 * round, and the round that places the most is kept.
 */
const labels = computed(() => {
  const choices = new Map(
    lines.value.map((line) => [
      line.id,
      places(line)
        .map((box, i, all) => ({ box, cost: i / all.length + 0.25 * lines.value.filter((other) => other !== line && lineCrosses(box, other.from, other.to)).length }))
        .sort((p, q) => p.cost - q.cost)
        .map((c) => c.box),
    ]),
  )
  let order = [...lines.value].sort((p, q) => choices.get(p.id)!.length - choices.get(q.id)!.length)
  let best = new Map<string, Place>()
  for (let round = 0; round < 12; round++) {
    const taken = new Map<string, Place>()
    const missed: Line[] = []
    for (const line of order) {
      const free = choices.get(line.id)!.find((box) => ![...taken.values()].some((other) => boxesOverlap(box, other)))
      if (free) taken.set(line.id, free)
      else missed.push(line)
    }
    if (taken.size > best.size || round === 0) best = taken
    if (!missed.length) break
    order = [...missed, ...order.filter((line) => !missed.includes(line))]
  }
  return { best, choices }
})

const hidden = computed(() => lines.value.length - labels.value.best.size)

/** What is pointed at: a line or a body. */
const pointed = ref<{ line?: string; body?: string } | null>(null)
watch(() => props.aspects, () => (pointed.value = null))

const isLit = (line: Line) => !pointed.value || line.id === pointed.value.line || line.a === pointed.value.body || line.b === pointed.value.body
const litBodies = computed(() => {
  const p = pointed.value
  return p ? new Set([p.body, ...lines.value.filter(isLit).flatMap((line) => [line.a, line.b])]) : null
})

/** The labels to draw. A line pointed at always shows its own, even where there was no room for it. */
const shownLabels = computed(() =>
  lines.value.flatMap((line) => {
    const box = labels.value.best.get(line.id) ?? (line.id === pointed.value?.line ? labels.value.choices.get(line.id)![0] : undefined)
    return box ? [{ line, box, transform: `translate(${box.x} ${box.y}) rotate(${(box.angle * 180) / Math.PI})` }] : []
  }),
)
const legend = computed(() => KINDS.filter(({ kind }) => lines.value.some((line) => line.kind === kind)))
</script>

<template>
  <div ref="root" class="aspect-wheel fullscreen-view">
    <div class="aspect-wheel-head"><FullscreenToggle :active="fullscreen.active.value" @toggle="fullscreen.toggle" /></div>

    <svg class="aspect-wheel-chart" :viewBox="`0 0 ${side} ${side}`" :width="side" :height="side" role="img" aria-label="The aspects between the bodies, on the zodiac">
      <circle v-for="r in [radii.outer, radii.signs, radii.disc]" :key="r" class="timeline-wheel-ring is-strong" :cx="centre" :cy="centre" :r="r" />
      <template v-for="(sign, i) in signs" :key="sign.name">
        <line class="timeline-wheel-ring is-strong" :x1="sign.from.x" :y1="sign.from.y" :x2="sign.to.x" :y2="sign.to.y" />
        <text class="aspect-wheel-sign" :x="sign.at.x" :y="sign.at.y">
          <title>{{ sign.name }}: {{ sign.start }}° to {{ sign.start + 30 }}°</title>
          <template v-if="terrestrial === false">{{ sign.start }}°</template><tspan v-else :class="signGlyphClass(i)">{{ sign.symbol }}&#xFE0E;</tspan>
        </text>
      </template>
      <line v-for="tick in ticks" :key="tick.deg" class="timeline-wheel-ring" :x1="tick.from.x" :y1="tick.from.y" :x2="tick.to.x" :y2="tick.to.y" />

      <g v-for="line in lines" :key="line.id" class="aspect-wheel-aspect" :class="[`is-${line.kind}`, { 'is-dim': !isLit(line) }]" @pointerenter="pointed = { line: line.id }" @pointerleave="pointed = null">
        <title>{{ line.title }}</title>
        <line class="aspect-wheel-line" :x1="line.from.x" :y1="line.from.y" :x2="line.to.x" :y2="line.to.y" :stroke-width="line.width" />
        <line class="aspect-wheel-hit" :x1="line.from.x" :y1="line.from.y" :x2="line.to.x" :y2="line.to.y" />
      </g>

      <template v-for="{ line, box } in shownLabels" :key="line.id">
        <g v-if="box.lead" class="aspect-wheel-aspect" :class="[`is-${line.kind}`, { 'is-dim': !isLit(line) }]">
          <line class="aspect-wheel-line aspect-wheel-lead" :x1="box.lead[0].x" :y1="box.lead[0].y" :x2="box.lead[1].x" :y2="box.lead[1].y" />
        </g>
      </template>
      <g v-for="{ line, box, transform } in shownLabels" :key="line.id" class="aspect-wheel-label" :class="{ 'is-dim': !isLit(line) }" :transform="transform">
        <rect :x="-box.hw" :y="-box.hh" :width="box.hw * 2" :height="box.hh * 2" rx="2" />
        <text :font-size="LABEL_SIZE">{{ line.text }}</text>
      </g>

      <g v-for="b in placed" :key="b.key" class="aspect-wheel-body" :class="[`body-${b.key}`, { 'is-dim': litBodies && !litBodies.has(b.key) }]" @pointerenter="pointed = { body: b.key }" @pointerleave="pointed = null">
        <title>{{ b.title }}</title>
        <line class="timeline-wheel-mark" :x1="b.mark[0].x" :y1="b.mark[0].y" :x2="b.mark[1].x" :y2="b.mark[1].y" />
        <text class="aspect-wheel-glyph" :x="b.glyph.x" :y="b.glyph.y"><tspan v-if="bodySymbol(b.key)" :class="bodyGlyphClass(b.key)">{{ bodySymbol(b.key) }}</tspan><template v-else>{{ b.key }}</template></text>
        <text class="aspect-wheel-degree" :x="b.degree.x" :y="b.degree.y">{{ b.degrees }}</text>
        <circle class="timeline-wheel-dot" :cx="b.dot.x" :cy="b.dot.y" r="2.5" />
      </g>
    </svg>

    <p class="timeline-wheel-legend">
      <span v-for="{ kind, label } in legend" :key="kind" class="timeline-wheel-key" :class="`is-${kind}`">{{ label }}</span>
      <span v-if="!lines.length">No aspects found.</span>
      <span v-if="hidden" class="aspect-wheel-hidden">{{ hidden }} {{ hidden === 1 ? 'label has' : 'labels have' }} no room: point at a line to see it</span>
    </p>
  </div>
</template>
