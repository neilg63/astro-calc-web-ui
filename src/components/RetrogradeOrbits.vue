<script setup lang="ts">
import { computed } from 'vue'
import { signDmsParts } from '../lib/degrees'
import { bodyGlyphClass, signGlyphClass } from '../lib/glyphs'
import { bodySymbol } from '../lib/bodies'
import { around, between, turn, type RetrogradeCycle, type RetrogradeMarker, type RetrogradePhase } from '../lib/retrogradeSamples'

/**
 * A retrograde seen from above the Sun: the Earth and the body on their orbits, and the
 * line of sight from the one through the other, which swings back as the faster of the two
 * overtakes on the inside. The ring round the drawing is the zodiac, and the mark on it is
 * where the body is seen from the Earth.
 *
 * It draws what `RetrogradeLoop` hands it. Latitudes are left out: every position is laid
 * on the plane of the ecliptic, the first point of Aries to the right and the signs running
 * anticlockwise.
 */
interface Helio {
  jd: number
  lng: number
  lat: number
  dist: number
}

const props = defineProps<{
  width: number
  height: number
  body: string
  name: string
  /** The moment on show, as a Julian Day, and the body's phase and geocentric longitude then. */
  jd: number
  phase: RetrogradePhase
  lng: number
  cycle: RetrogradeCycle
  markers: RetrogradeMarker[]
  /** Heliocentric samples of the body and of the Earth over the span drawn. */
  path: Helio[]
  earth: Helio[]
  phaseAt: (jd: number) => RetrogradePhase
}>()

const centre = computed(() => ({ x: props.width / 2, y: props.height / 2 }))
const ringOuter = computed(() => Math.min(props.width, props.height) / 2 - 4)
const ringInner = computed(() => ringOuter.value - 24)
const plotRadius = computed(() => ringInner.value - 14)

/** Distance from the Sun in the plane of the ecliptic. */
const flat = (p: { dist: number; lat: number }) => p.dist * Math.cos((p.lat * Math.PI) / 180)
const farthest = computed(() => Math.max(...props.path.map(flat), ...props.earth.map(flat), 1e-6))
/** Beyond Jupiter the Earth's orbit would be a speck at true scale, so distances are drawn by their square roots. */
const squeezed = computed(() => farthest.value > 6)
const radius = (dist: number) => plotRadius.value * (dist / farthest.value) ** (squeezed.value ? 0.5 : 1)
/** A point at a longitude and a radius in the drawing. */
function polar(lng: number, r: number) {
  const a = (lng * Math.PI) / 180
  return { x: centre.value.x + r * Math.cos(a), y: centre.value.y - r * Math.sin(a) }
}
const place = (p: { lng: number; lat: number; dist: number }) => polar(p.lng, radius(flat(p)))

/** A body's position at a moment, read between its samples. */
function at(list: Helio[], jd: number) {
  const s = around(list, jd)
  if (!s) return { lng: 0, lat: 0, dist: 1 }
  return { lng: s.a.lng + turn(s.b.lng - s.a.lng) * s.f, lat: between(s.a.lat, s.b.lat, s.f), dist: between(s.a.dist, s.b.dist, s.f) }
}
const points = (list: { x: number; y: number }[]) => list.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

const earthPath = computed(() => points(props.earth.map(place)))
/** The body's path in stretches of one phase each, a sample shared where two meet. */
const stretches = computed(() => {
  const list: { phase: RetrogradePhase; points: string }[] = []
  let from = 0
  for (let i = 1; i <= props.path.length; i++) {
    const phase = props.phaseAt(props.path[from]!.jd)
    if (i < props.path.length && props.phaseAt(props.path[i]!.jd) === phase) continue
    list.push({ phase, points: points(props.path.slice(from, Math.min(i + 1, props.path.length)).map(place)) })
    from = i
  }
  return list
})
/** How far round the Sun the body goes in the span: a short arc is given its whole orbit as a faint circle. */
const swept = computed(() => props.path.slice(1).reduce((sum, p, i) => sum + Math.abs(turn(p.lng - props.path[i]!.lng)), 0))
const guide = computed(() => (swept.value < 200 && props.path.length ? radius(props.path.reduce((sum, p) => sum + flat(p), 0) / props.path.length) : null))

/** The signs round the rim. */
const signs = computed(() =>
  Array.from({ length: 12 }, (_, i) => ({
    index: i,
    edge: { from: polar(i * 30, ringInner.value), to: polar(i * 30, ringOuter.value) },
    at: polar(i * 30 + 15, (ringInner.value + ringOuter.value) / 2),
    symbol: `${signDmsParts(i * 30 + 15).symbol}︎`,
  })),
)
/** A stretch of the rim between two longitudes, as a closed shape. */
function rim(from: number, to: number): string {
  const [a, b, c, d] = [polar(from, ringOuter.value), polar(to, ringOuter.value), polar(to, ringInner.value), polar(from, ringInner.value)]
  const large = to - from > 180 ? 1 : 0
  return `M${a.x} ${a.y}A${ringOuter.value} ${ringOuter.value} 0 ${large} 0 ${b.x} ${b.y}L${c.x} ${c.y}A${ringInner.value} ${ringInner.value} 0 ${large} 1 ${d.x} ${d.y}Z`
}
/** The degrees the body is seen to pass three times, between its two stations. */
const zone = computed(() => {
  const from = props.cycle.retroEnd.lng
  return rim(from, from + Math.abs(turn(props.cycle.retroStart.lng - from)))
})

/**
 * The line from the Earth through the body, carried a little beyond it. The zodiac is too
 * far off for the line to be run to the rim: its direction is shown there instead, by a
 * line from the middle that runs beside it.
 */
function sight(jd: number) {
  const [e, b] = [place(at(props.earth, jd)), place(at(props.path, jd))]
  const [dx, dy] = [b.x - e.x, b.y - e.y]
  const length = Math.hypot(dx, dy) || 1
  const [ux, uy] = [dx / length, dy / length]
  // No further than the rim's inner edge.
  const [ox, oy] = [b.x - centre.value.x, b.y - centre.value.y]
  const along = -(ox * ux + oy * uy)
  const room = along + Math.sqrt(Math.max(along * along - (ox * ox + oy * oy - (ringInner.value - 6) ** 2), 0))
  const reach = Math.max(0, Math.min(44, room))
  return { earth: e, body: b, end: { x: b.x + ux * reach, y: b.y + uy * reach }, angle: (Math.atan2(uy, ux) * 180) / Math.PI }
}
const now = computed(() => ({ ...sight(props.jd), seen: polar(props.lng, ringInner.value) }))
/** The lines of sight at the stations and at the meeting with the Sun, faintly, and the body there. */
const moments = computed(() => props.markers.filter((m) => !m.key.startsWith('shadow')).map((m) => ({ ...m, ...sight(m.jd) })))
const symbol = computed(() => bodySymbol(props.body) || props.name.slice(0, 2))
</script>

<template>
  <div class="retro-loop-stage">
    <svg class="retro-loop-chart retro-orbits" :viewBox="`0 0 ${width} ${height}`" :height="height" role="img" :aria-label="`The Earth and ${name} round the Sun through the retrograde, with the line of sight from the one to the other`">
      <path class="retro-loop-zone" :d="zone"><title>The degrees passed three times</title></path>
      <circle class="retro-orbits-rim" :cx="centre.x" :cy="centre.y" :r="ringOuter" />
      <circle class="retro-orbits-rim" :cx="centre.x" :cy="centre.y" :r="ringInner" />
      <g v-for="sign in signs" :key="sign.index">
        <line class="retro-orbits-rim" :x1="sign.edge.from.x" :y1="sign.edge.from.y" :x2="sign.edge.to.x" :y2="sign.edge.to.y" />
        <text class="retro-loop-label" :x="sign.at.x" :y="sign.at.y"><tspan :class="signGlyphClass(sign.index)">{{ sign.symbol }}</tspan></text>
      </g>

      <circle v-if="guide" class="retro-orbits-guide" :cx="centre.x" :cy="centre.y" :r="guide" />
      <polyline class="retro-orbits-earth" :points="earthPath" />
      <g v-for="(part, i) in stretches" :key="i" class="retro-loop-stretch" :class="`is-${part.phase}`">
        <polyline class="retro-loop-path" :points="part.points" />
      </g>

      <g v-for="m in moments" :key="m.key">
        <line class="retro-orbits-sight is-past" :x1="m.earth.x" :y1="m.earth.y" :x2="m.body.x" :y2="m.body.y" />
        <circle class="retro-loop-event" :cx="m.earth.x" :cy="m.earth.y" r="3" />
        <circle class="retro-loop-event" :cx="m.body.x" :cy="m.body.y" r="3.5"><title>{{ m.label }}</title></circle>
      </g>

      <circle class="retro-loop-sun" :cx="centre.x" :cy="centre.y" r="9"><title>The Sun</title></circle>
      <line v-if="!squeezed" class="retro-orbits-sight is-beside" :class="`is-${phase}`" :x1="centre.x" :y1="centre.y" :x2="now.seen.x" :y2="now.seen.y" />
      <line class="retro-orbits-sight" :class="`is-${phase}`" :x1="now.earth.x" :y1="now.earth.y" :x2="now.end.x" :y2="now.end.y" />
      <path class="retro-orbits-head" :class="`is-${phase}`" d="M6 0L-4 -4L-4 4Z" :transform="`translate(${now.end.x} ${now.end.y}) rotate(${now.angle})`" />
      <g class="retro-orbits-seen" :class="`is-${phase}`" :transform="`translate(${now.seen.x} ${now.seen.y})`">
        <circle r="5"><title>Where {{ name }} is seen from the Earth</title></circle>
      </g>
      <g class="retro-loop-body is-earth" :transform="`translate(${now.earth.x} ${now.earth.y})`">
        <circle r="9" />
        <text><tspan :class="bodyGlyphClass('ea')">{{ bodySymbol('ea') || 'E' }}</tspan></text>
        <title>The Earth</title>
      </g>
      <g class="retro-loop-body" :class="`is-${phase}`" :transform="`translate(${now.body.x} ${now.body.y})`">
        <circle r="10" />
        <text><tspan :class="bodyGlyphClass(body)">{{ symbol }}</tspan></text>
      </g>
    </svg>
    <p class="retro-orbits-note">
      Seen from north of the ecliptic, the signs running anticlockwise from 0° Aries on the right; distances from the Sun
      {{ squeezed ? 'drawn by their square roots, so that the Earth\'s orbit can be seen' : 'to scale' }}.
      The mark on the ring is where {{ name }} is seen from the Earth{{ squeezed ? '' : ': the dashed line to it from the Sun runs beside the line of sight' }}; the zodiac itself lies far beyond the drawing.
    </p>
  </div>
</template>
