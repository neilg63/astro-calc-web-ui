<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { bodySymbol } from '../lib/bodies'
import { bodyGlyphClass, signGlyphClass } from '../lib/glyphs'
import { ZODIAC_SIGNS, formatFullDms, formatSignDms } from '../lib/degrees'
import { round } from '../lib/format'
import FullscreenToggle from './FullscreenToggle.vue'
import { useFullscreen } from '../lib/fullscreen'

/**
 * The bodies of one moment drawn on the sky, in one of three ways:
 *
 * - `dome`: the whole sky seen looking up, the zenith at the centre and the horizon a bold
 *   ring, with the sky below the horizon in the band outside it;
 * - `panorama`: azimuth from north along the bottom against altitude;
 * - `ecliptic`: ecliptic longitude along the bottom against ecliptic latitude, exaggerated.
 *
 * The first two need a horizon, so an observer on the Earth.
 */
interface SkyBody {
  key: string
  lng: number
  lat: number
  /** Azimuth as the API gives it (see `azimuthFromNorth`); null where there is no horizon. */
  azi: number | null
  alt: number | null
  dist?: number | null
}

const props = defineProps<{
  bodies: SkyBody[]
  view: 'dome' | 'panorama' | 'ecliptic'
  /** Display name of a body, for the line of values. */
  nameOf: (key: string) => string
  /** False away from the Earth: longitudes are then given round the whole circle, not by sign. */
  terrestrial?: boolean
  /**
   * How the azimuths are counted. The API counts from the south westwards, except in local
   * space, where it counts from north through east: true for that.
   */
  azimuthFromNorth?: boolean
}>()

/** The whole view can take the screen. */
const root = ref<HTMLElement | null>(null)
const fullscreen = useFullscreen(root)

const WIDTH = 680
const LEFT = 40
const RIGHT = 640
const HEIGHTS = { dome: 520, panorama: 380, ecliptic: 300 }
const rad = (deg: number) => (deg * Math.PI) / 180

/** Whether the bodies have azimuth and altitude. */
const hasHorizon = computed(() => props.bodies.some((b) => b.alt !== null && b.alt !== undefined))
const drawable = computed(() => props.view === 'ecliptic' || hasHorizon.value)
const height = computed(() => HEIGHTS[props.view])

/** Azimuth from north through east. */
const fromNorth = (b: SkyBody) => ((b.azi ?? 0) + (props.azimuthFromNorth ? 0 : 180)) % 360

// ---- Whole-sky dome ----
const DOME = { cx: 340, cy: 255, r: 220 }
/** Distance from the centre of the dome for an altitude: the zenith at 0, the nadir at the rim. */
const domeRadius = (alt: number) => ((90 - alt) / 180) * DOME.r
/** A point of the dome: north at the top and, looking up, east on the left. */
function domePoint(azimuth: number, r: number): { x: number; y: number } {
  return { x: DOME.cx - r * Math.sin(rad(azimuth)), y: DOME.cy - r * Math.cos(rad(azimuth)) }
}
const domeRings = [60, 30, -30, -60].map((alt) => ({ alt, r: domeRadius(alt), label: `${alt < 0 ? '−' : ''}${Math.abs(alt)}°` }))
const domeSpokes = Array.from({ length: 8 }, (_, i) => domePoint(i * 45, DOME.r))
const domeCompass = (['N', 'E', 'S', 'W'] as const).map((label, i) => ({ label, ...domePoint(i * 90, DOME.r + 16) }))

// ---- Horizon panorama ----
const PANO = { zero: 180, scale: 2.4 }
const panoX = (azimuth: number) => LEFT + (azimuth / 360) * (RIGHT - LEFT)
const panoY = (alt: number) => PANO.zero - alt * PANO.scale
const panoLevels = [60, 30, -30, -60].map((alt) => ({ alt, y: panoY(alt), label: `${alt > 0 ? '+' : '−'}${Math.abs(alt)}°` }))
const panoCompass = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW', 'N'].map((label, i) => ({ label, x: panoX(i * 45), major: label.length === 1 }))

// ---- Ecliptic band ----
const BAND = { zero: 140, half: 84 }
/** Degrees of latitude from the ecliptic to the edge of the band: wide enough for every body. */
const bandRange = computed(() => {
  const widest = props.bodies.reduce((m, b) => Math.max(m, Math.abs(b.lat)), 0)
  return widest <= 6 ? 7 : Math.ceil(widest / 3) * 3 + 1
})
const bandScale = computed(() => BAND.half / bandRange.value)
const bandX = (lng: number) => LEFT + ((((lng % 360) + 360) % 360) / 360) * (RIGHT - LEFT)
const bandY = (lat: number) => BAND.zero - lat * bandScale.value
const bandLevels = computed(() => {
  const step = bandRange.value > 13 ? 6 : 3
  const out: { y: number; label: string }[] = []
  for (let lat = step; lat < bandRange.value; lat += step) {
    out.push({ y: bandY(lat), label: `+${lat}°` }, { y: bandY(-lat), label: `−${lat}°` })
  }
  return out
})
const bandSigns = ZODIAC_SIGNS.map((sign, i) => ({ ...sign, x: bandX(i * 30), mid: LEFT + ((i * 30 + 15) / 360) * (RIGHT - LEFT), start: i * 30 }))

// ---- The bodies ----
interface Placed {
  body: SkyBody
  x: number
  y: number
  up: boolean
  label: string
  /** The classes of the label's symbol, where it is one. */
  glyph?: string
  isAngle: boolean
  lx: number
  ly: number
}

/** Where a label may sit round its dot, in order of preference. */
const LABEL_SPOTS: [number, number][] = [
  [0, -17], [0, 17], [18, -2], [-18, -2], [15, -13], [-15, -13], [15, 13], [-15, 13], [0, -31], [0, 31], [32, 0], [-32, 0], [26, -22], [-26, -22], [26, 22], [-26, 22],
]

const placed = computed<Placed[]>(() => {
  if (!drawable.value) return []
  const list: Placed[] = props.bodies
    .filter((b) => props.view === 'ecliptic' || (b.alt !== null && b.azi !== null))
    .map((body) => {
      const at =
        props.view === 'dome'
          ? domePoint(fromNorth(body), domeRadius(body.alt as number))
          : props.view === 'panorama'
            ? { x: panoX(fromNorth(body)), y: panoY(body.alt as number) }
            : { x: bandX(body.lng), y: bandY(body.lat) }
      const isAngle = body.key === 'as'
      const symbol = bodySymbol(body.key)
      // Without a horizon nothing is below it.
      return { body, ...at, up: body.alt === null || body.alt === undefined || body.alt >= 0, label: isAngle ? 'AC' : symbol ? `${symbol}︎` : body.key, glyph: !isAngle && symbol ? bodyGlyphClass(body.key) : undefined, isAngle, lx: at.x, ly: at.y - 17 }
    })
  // Each label takes the first spot clear of every dot and of the labels placed before it,
  // or failing that the spot farthest from them.
  const labels: { x: number; y: number }[] = []
  for (const p of list) {
    let best = LABEL_SPOTS[0]!
    let bestRoom = -1
    for (const spot of LABEL_SPOTS) {
      const x = p.x + spot[0]
      const y = p.y + spot[1]
      if (x < 12 || x > WIDTH - 12 || y < 10 || y > height.value - 10) continue
      let room = Infinity
      for (const other of list) if (other !== p) room = Math.min(room, Math.hypot(other.x - x, other.y - y) - 3)
      for (const l of labels) room = Math.min(room, Math.hypot(l.x - x, l.y - y) - 5)
      if (room >= 13) {
        best = spot
        bestRoom = room
        break
      }
      if (room > bestRoom) {
        best = spot
        bestRoom = room
      }
    }
    p.lx = p.x + best[0]
    p.ly = p.y + best[1]
    labels.push({ x: p.lx, y: p.ly })
  }
  return list
})

/** The body whose values are shown: the one last pointed at. */
const picked = ref<string | null>(null)
watch(
  () => props.bodies,
  () => {
    if (!props.bodies.some((b) => b.key === picked.value)) picked.value = null
  },
)
const readout = computed(() => {
  const b = props.bodies.find((body) => body.key === picked.value)
  if (!b) return null
  const parts = [props.terrestrial === false ? formatFullDms(b.lng) : formatSignDms(b.lng), `lat ${round(b.lat, 2)}°`]
  if (b.alt !== null && b.azi !== null) parts.push(`alt ${round(b.alt, 1)}°`, `az ${round(fromNorth(b), 1)}° from N`)
  if (b.dist) parts.push(`${round(b.dist, b.dist < 0.01 ? 6 : 3)} AU`)
  return { name: props.nameOf(b.key), values: parts.join(' · ') }
})
</script>

<template>
  <div ref="root" class="sky-chart fullscreen-view" :class="`is-${view}`">
    <b-notification v-if="!drawable" type="is-warning is-light" :closable="false">
      There is no horizon from this centre, so no azimuth or altitude to draw. The Ecliptic Band tab is still available.
    </b-notification>
    <template v-else>
      <div class="sky-chart-head">
        <p class="sky-chart-readout">
          <template v-if="readout"><strong>{{ readout.name }}</strong> · {{ readout.values }}</template>
          <template v-else>Point at a body for its values</template>
        </p>
        <FullscreenToggle :active="fullscreen.active.value" @toggle="fullscreen.toggle" />
      </div>

      <svg class="sky-chart-drawing" :viewBox="`0 0 ${WIDTH} ${height}`" role="img" :aria-label="view === 'dome' ? 'The bodies on the whole sky' : view === 'panorama' ? 'The bodies by azimuth and altitude' : 'The bodies along the ecliptic'">
        <template v-if="view === 'dome'">
          <circle class="sky-chart-below" :cx="DOME.cx" :cy="DOME.cy" :r="DOME.r" />
          <circle class="sky-chart-sky" :cx="DOME.cx" :cy="DOME.cy" :r="DOME.r / 2" />
          <circle v-for="ring in domeRings" :key="ring.alt" class="sky-chart-grid" :class="{ 'is-dashed': ring.alt < 0 }" :cx="DOME.cx" :cy="DOME.cy" :r="ring.r" />
          <line v-for="(spoke, i) in domeSpokes" :key="i" class="sky-chart-grid" :x1="DOME.cx" :y1="DOME.cy" :x2="spoke.x" :y2="spoke.y" />
          <circle class="sky-chart-horizon" :cx="DOME.cx" :cy="DOME.cy" :r="DOME.r / 2" />
          <text v-for="c in domeCompass" :key="c.label" class="sky-chart-compass" :x="c.x" :y="c.y">{{ c.label }}</text>
          <text v-for="ring in domeRings" :key="ring.alt" class="sky-chart-scale is-start" :x="DOME.cx + 6" :y="DOME.cy - ring.r + 11">{{ ring.label }}</text>
          <text class="sky-chart-scale is-start" :x="DOME.cx + 6" :y="DOME.cy - DOME.r / 2 + 11">horizon</text>
          <text class="sky-chart-scale is-start" :x="DOME.cx + 20" :y="DOME.cy + 6">zenith</text>
        </template>

        <template v-else-if="view === 'panorama'">
          <rect class="sky-chart-below" :x="LEFT" :y="PANO.zero" :width="RIGHT - LEFT" :height="60 * PANO.scale" />
          <g v-for="level in panoLevels" :key="level.alt">
            <line class="sky-chart-grid" :x1="LEFT" :y1="level.y" :x2="RIGHT" :y2="level.y" />
            <text class="sky-chart-scale is-end" :x="LEFT - 6" :y="level.y">{{ level.label }}</text>
          </g>
          <g v-for="(c, i) in panoCompass" :key="i">
            <line class="sky-chart-grid is-dashed" :x1="c.x" :y1="panoY(60)" :x2="c.x" :y2="panoY(-60)" />
            <text :class="c.major ? 'sky-chart-compass' : 'sky-chart-scale'" :x="c.x" :y="panoY(-60) + 16">{{ c.label }}</text>
          </g>
          <line class="sky-chart-horizon" :x1="LEFT" :y1="PANO.zero" :x2="RIGHT" :y2="PANO.zero" />
          <text class="sky-chart-scale is-end" :x="LEFT - 6" :y="PANO.zero">0°</text>
        </template>

        <template v-else>
          <rect class="sky-chart-sun-path" :x="LEFT" :y="bandY(1.5)" :width="RIGHT - LEFT" :height="3 * bandScale" />
          <g v-for="(sign, i) in bandSigns" :key="sign.name">
            <line class="sky-chart-grid" :x1="sign.x" :y1="bandY(bandRange)" :x2="sign.x" :y2="bandY(-bandRange)" />
            <text :class="terrestrial === false ? 'sky-chart-scale' : 'sky-chart-sign'" :x="terrestrial === false ? sign.x : sign.mid" :y="bandY(bandRange) - 12">
              <title>{{ sign.name }}: {{ sign.start }}° to {{ sign.start + 30 }}°</title>
              <template v-if="terrestrial === false">{{ sign.start }}°</template><tspan v-else :class="signGlyphClass(i)">{{ sign.symbol }}&#xFE0E;</tspan>
            </text>
          </g>
          <line class="sky-chart-grid" :x1="RIGHT" :y1="bandY(bandRange)" :x2="RIGHT" :y2="bandY(-bandRange)" />
          <g v-for="level in bandLevels" :key="level.label">
            <line class="sky-chart-grid is-dashed" :x1="LEFT" :y1="level.y" :x2="RIGHT" :y2="level.y" />
            <text class="sky-chart-scale is-end" :x="LEFT - 6" :y="level.y">{{ level.label }}</text>
          </g>
          <line class="sky-chart-horizon is-ecliptic" :x1="LEFT" :y1="BAND.zero" :x2="RIGHT" :y2="BAND.zero" />
          <text class="sky-chart-scale is-end" :x="LEFT - 6" :y="BAND.zero">0°</text>
        </template>

        <g
          v-for="p in placed"
          :key="p.body.key"
          class="sky-chart-body"
          :class="[`body-${p.body.key}`, p.up ? 'is-up' : 'is-down', { 'is-picked': picked === p.body.key }]"
          tabindex="0"
          @pointerenter="picked = p.body.key"
          @focus="picked = p.body.key"
          @click="picked = p.body.key"
        >
          <rect v-if="p.isAngle" class="sky-chart-dot" :x="p.x - 4.5" :y="p.y - 4.5" width="9" height="9" :transform="`rotate(45 ${p.x} ${p.y})`" />
          <circle v-else class="sky-chart-dot" :cx="p.x" :cy="p.y" :r="p.up ? 5 : 4.5" />
          <text class="sky-chart-label" :class="{ 'is-angle': p.isAngle }" :x="p.lx" :y="p.ly"><tspan :class="p.glyph">{{ p.label }}</tspan></text>
          <circle class="sky-chart-hit" :cx="p.x" :cy="p.y" r="12" />
        </g>
      </svg>

      <p class="sky-chart-caption">
        <template v-if="view === 'dome'">Looking up: zenith at the centre, horizon the bold ring, the sky below the horizon in the grey outer band (east on the left)</template>
        <template v-else-if="view === 'panorama'">Azimuth from north (across) against altitude (up); grey band = below the horizon</template>
        <template v-else>Ecliptic longitude (across) against ecliptic latitude (up, exaggerated); shaded band = the Sun's path ±1.5°</template>
      </p>
      <p v-if="hasHorizon" class="sky-chart-legend">
        <span class="sky-chart-key is-up">Above horizon</span>
        <span class="sky-chart-key is-down">Below horizon</span>
      </p>
    </template>
  </div>
</template>
