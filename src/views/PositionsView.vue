<script setup lang="ts">
import { LEXICON } from '../lib/lexicon'
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEndpoint } from '../api/useEndpoint'
import { CORE_BODY_KEYS, useReferenceStore } from '../stores/reference'
import { usePreferencesStore } from '../stores/preferences'
import { ayanamshaApplies, momentParams, useAyanamshaChoice, useAyanamshaKey, useMomentForm, useViewForm, viewParams } from '../lib/queryForms'
import { perspective, positionBodies } from '../lib/perspectives'
import { ayanamshaLabel } from '../lib/zodiac'
import { coordColumns, formatPercent, round } from '../lib/format'
import AyanamshaFields from '../components/AyanamshaFields.vue'
import AyanamshaList from '../components/AyanamshaList.vue'
import AyanamshaSelect from '../components/AyanamshaSelect.vue'
import BodyKey from '../components/BodyKey.vue'
import BodySelect from '../components/BodySelect.vue'
import { initialBodies } from '../lib/bodySets'
import DegreeValue from '../components/DegreeValue.vue'
import MomentFields from '../components/MomentFields.vue'
import PointsList from '../components/PointsList.vue'
import ResultPanel from '../components/ResultPanel.vue'
import RunButton from '../components/RunButton.vue'
import ViewFields from '../components/ViewFields.vue'
import SkyChart from '../components/SkyChart.vue'
import { isTerrestrial } from '../lib/perspectives'
import type { Angles, AyanamshaValue, BodyPosition, ExtendedBodyPosition, GeoJson, PhenoEntry } from '../api/types'

/**
 * Several bodies at one moment, in two depths, each its own endpoint: positions in one
 * coordinate system (the default tab), and extended positions in all three systems. The
 * extended positions have one table tab, whose header buttons show or hide the speeds and
 * the phenomena of each body, and three drawings: the ecliptic band, the whole-sky dome and
 * the horizon panorama. The last tab lists the phenomena alone, from their own endpoint, for
 * the bodies and the moment only. One form serves every tab:
 * the bodies, the moment, the perspective and the place. Each tab is a pane holding its own
 * results. Choosing a tab sends its query, unless the answer to that very query is already
 * kept: see `RunMode` in `useEndpoint`.
 */
type Mode = 'positions' | 'extended' | 'ecliptic_band' | 'dome' | 'panorama' | 'phenomena'

const TABS: { mode: Mode; label: string; icon: string; blurb: string }[] = [
  { mode: 'positions', label: 'Positions', icon: 'map-marker-multiple', blurb: "Several bodies at one moment, in one coordinate system. From a place on the Earth's surface the ascendant leads the list." },
  { mode: 'extended', label: 'Extended', icon: 'table-large', blurb: 'Ecliptic, equatorial and horizontal coordinates together, with their daily speeds and the phenomena of each body on request. On the Earth this needs a place; from other centres there is no horizon.' },
  { mode: 'ecliptic_band', label: 'Ecliptic Band', icon: 'chart-scatter-plot', blurb: 'The bodies along the zodiac, ecliptic longitude against latitude, from the extended positions.' },
  { mode: 'dome', label: 'Sky Dome', icon: 'weather-night', blurb: 'The bodies on the whole sky, by azimuth and altitude, from the extended positions. This needs a place on the Earth.' },
  { mode: 'panorama', label: 'Horizon Panorama', icon: 'image-filter-hdr', blurb: 'The bodies round the horizon, azimuth against altitude, from the extended positions. This needs a place on the Earth.' },
  { mode: 'phenomena', label: 'Phenomena', icon: 'telescope', blurb: 'Phase, elongation, apparent diameter and magnitude of each body.' },
]
/** The three drawings of the same query. */
const CHART_TABS: { mode: Mode; label: string; icon: string; view: 'dome' | 'panorama' | 'ecliptic' }[] = [
  { ...TABS[2]!, view: 'ecliptic' },
  { ...TABS[3]!, view: 'dome' },
  { ...TABS[4]!, view: 'panorama' },
]

const route = useRoute()
const router = useRouter()
const prefs = usePreferencesStore()
const reference = useReferenceStore()

/** The tab in force is in the address (`?tab=dome`), so that each can be linked to. */
const activeTab = computed({
  // `extended_speeds` was a tab of its own before the speeds became a button of Extended.
  get: () => Math.max(TABS.findIndex((t) => t.mode === (route.query.tab === 'extended_speeds' ? 'extended' : route.query.tab)), 0),
  set: (index: number) => {
    const mode = TABS[index]?.mode ?? 'positions'
    router.replace({ query: { ...route.query, tab: mode === 'positions' ? undefined : mode } })
  },
})
const mode = computed<Mode>(() => TABS[activeTab.value]!.mode)
const blurb = computed(() => TABS[activeTab.value]!.blurb)

const moment = useMomentForm()
const view = useViewForm()
const form = reactive({ bodies: initialBodies('positions', CORE_BODY_KEYS), paired: false })
/** The last tab lists the phenomena, which depend on the bodies and the moment alone. */
const isPhenomena = computed(() => mode.value === 'phenomena')
/** Every tab between the first and the last shows the extended positions. */
const isExtended = computed(() => activeTab.value >= 1 && !isPhenomena.value)
// Positions can list several ayanamshas beside tropical longitudes; the extended positions take one.
const ayaChoice = useAyanamshaChoice(() => view.ps)
const ayaKey = useAyanamshaKey(() => view.ps)

/** Only an observer on the Earth has a horizon, and so needs a place for extended positions. */
const onEarth = computed(() => perspective(view.ps).earth)

// ---- Positions ----
interface PositionsResult {
  date: unknown
  geo: GeoJson
  cs: string
  ps: string
  sidereal: boolean
  ayanamshas: AyanamshaValue[]
  bodies: BodyPosition[]
  /** The chart points of the moment and place: from a place on the Earth's surface only. */
  points?: Angles
}
const positions = useEndpoint<PositionsResult>('/positions')
/** The angle columns follow the coordinate system of the response. */
const cols = computed(() => coordColumns(positions.data.value?.cs))

// ---- Extended positions ----
/** The fields of a body without its key. */
type ViewBlock = Omit<ExtendedBodyPosition, 'key'>

/**
 * A body of a `ps=both` response: the same fields from the centre of the Earth (`geo`, the
 * perspective's short key; `geoc` from an older API) and from the place.
 */
interface PairedBody {
  key: string
  geo?: ViewBlock
  geoc?: ViewBlock
  topo: ViewBlock
}

/** A table row: a body, or one of its two views in a paired result. */
interface ExtendedRow extends ExtendedBodyPosition {
  view?: 'geoc' | 'topo'
  /** The body's phenomena, where they were asked for and it has any. */
  pheno?: Omit<PhenoEntry, 'key'> & { tilt?: number }
}

const VIEW_LABELS = LEXICON.pairedViews

interface ExtendedResult {
  date: unknown
  geo: GeoJson
  cs: string
  ps: string
  sidereal: boolean
  ayanamshas: AyanamshaValue[]
  /** With `ps=both` each body holds a geocentric and a topocentric block. */
  bodies: (ExtendedBodyPosition | PairedBody)[]
  points?: Angles
}
const extended = useEndpoint<ExtendedResult>('/extended-positions')

/** Geocentric and topocentric values can be paired: the two perspectives that differ by parallax. */
const canPair = computed(() => view.ps === 'topo' || view.ps === 'geo')
const paired = computed(() => form.paired && canPair.value)
/** Whether the extended result on screen is a paired one. */
const isPaired = computed(() => extended.data.value?.ps === 'both')

/** One row per body, or two in a paired result: geocentric first, topocentric under it. */
const extendedRows = computed<ExtendedRow[]>(() =>
  (extended.data.value?.bodies ?? []).flatMap((body): ExtendedRow[] =>
    'topo' in body ? [{ key: body.key, view: 'geoc', ...((body.geo ?? body.geoc) as ViewBlock) }, { key: body.key, view: 'topo', ...body.topo }] : [body],
  ),
)

/** The bodies the drawings show: as seen from the place where a paired result gives both views. */
const chartBodies = computed(() => extendedRows.value.filter((row) => row.view !== 'geoc'))

function bodyName(key: string): string {
  return reference.bodies.find((b) => b.key === key)?.name ?? key
}

function extendedRowClass(row: ExtendedRow): string {
  return row.view ? `is-${row.view}` : ''
}

/** Whether the result has azimuth and altitude: not so from a centre away from the Earth. */
const hasHorizon = computed(() => extendedRows.value.some((row) => row.azi !== null && row.azi !== undefined))

/**
 * The columns of the Extended table that its header buttons show: both start hidden. The
 * query always asks for everything, so the buttons change only what is on screen.
 */
const showSpeeds = ref(route.query.tab === 'extended_speeds')
const showPheno = ref(false)
/** Whether the result on screen carries phenomena for any body. */
const hasPheno = computed(() => extendedRows.value.some((row) => row.pheno))
/** A numeric column of the Extended table. Its header is short and turned; `title` is the full name. */
interface ExtendedColumn {
  field: string
  label: string
  title: string
  /** `is-speed` for a speed, `is-pheno` for a phenomenon; the first of those is also `is-pheno-first`. */
  kind: string
  shown: boolean
  text: (row: ExtendedRow) => string | number
  /** The value as the API gave it, for the cell's tooltip where the cell shows it rounded. */
  full: (row: ExtendedRow) => number | null | undefined
}

/** A cell's tooltip: the unrounded value, where rounding has shortened what the cell shows. */
function fullValue(column: ExtendedColumn, row: ExtendedRow): string | undefined {
  const value = column.full(row)
  return typeof value === 'number' && String(value) !== String(column.text(row)) ? String(value) : undefined
}

/** The numeric columns after the longitude: each coordinate with its speed, then the phenomena. */
const extendedColumns = computed<ExtendedColumn[]>(() => {
  const speeds = showSpeeds.value
  const horizon = hasHorizon.value
  const pheno = showPheno.value && hasPheno.value
  const value = (field: keyof ExtendedBodyPosition, title: string, label: string, shown = true, places?: number): ExtendedColumn => ({
    field,
    label,
    title,
    kind: field.endsWith('_speed') ? 'is-speed' : '',
    shown: shown && (!field.endsWith('_speed') || speeds),
    text: (row) => round(row[field] as number | null, places),
    full: (row) => row[field] as number | null,
  })
  type Pheno = NonNullable<ExtendedRow['pheno']>
  const phenomenon = (field: keyof Pheno, title: string, label: string, text: (p: Pheno) => string | number | null | undefined, first = false): ExtendedColumn => ({
    field: `pheno.${field}`,
    label,
    title,
    kind: first ? 'is-pheno is-pheno-first' : 'is-pheno',
    shown: pheno,
    text: (row) => (row.pheno ? (text(row.pheno) ?? '—') : '—'),
    // The diameter is shown in arcseconds, so its full value is given in them too.
    full: (row) => (field === 'diameter' && row.pheno ? row.pheno.diameter * 3600 : row.pheno?.[field]),
  })
  const number = (v: number | null | undefined, places?: number) => (typeof v === 'number' ? round(v, places) : null)
  return [
    value('lng_speed', 'Speed in ecliptic longitude, degrees per day', 'Lng. speed'),
    value('lat', 'Ecliptic latitude', 'Latitude'),
    value('lat_speed', 'Speed in ecliptic latitude, degrees per day', 'Lat. speed'),
    value('ras', 'Right ascension, in degrees', 'Right asc.'),
    value('ras_speed', 'Speed in right ascension, degrees per day', 'RA speed'),
    value('dcl', 'Declination', 'Declination'),
    value('dcl_speed', 'Speed in declination, degrees per day', 'Decl speed'),
    value('azi', 'Azimuth', 'Azimuth', horizon),
    value('azi_speed', 'Speed in azimuth, degrees per day', 'Azi. speed', horizon),
    value('alt', 'Altitude above the horizon', 'Altitude', horizon),
    value('alt_speed', 'Speed in altitude, degrees per day', 'Alt. speed', horizon),
    value('dist', 'Distance, in astronomical units', 'Distance'),
    value('dist_speed', 'Speed in distance, astronomical units per day', 'Dist speed'),
    phenomenon('phase_angle', 'Phase angle: the angle between the Sun and the observer, seen from the body', 'Phase angle', (p) => number(p.phase_angle), true),
    phenomenon('illuminated', 'Illuminated fraction of the disc', 'Illuminated', (p) => formatPercent(p.illuminated, 1)),
    phenomenon('elongation', 'Elongation: angular distance from the Sun', 'Elongation', (p) => number(p.elongation)),
    phenomenon('diameter', 'Apparent diameter of the disc, in arcseconds', 'Diam. (″)', (p) => number(p.diameter * 3600, 2)),
    phenomenon('magnitude', 'Apparent visual magnitude', 'Magnitude', (p) => number(p.magnitude, 2)),
    phenomenon('tilt', "Axial tilt to the body's orbit round its parent, in degrees", 'Axial tilt', (p) => number(p.tilt, 2)),
  ]
})

// ---- Phenomena ----
interface PhenoResult {
  date: unknown
  bodies: PhenoEntry[]
}
const pheno = useEndpoint<PhenoResult>('/pheno')

/** The button that sends the query, so that choosing a tab can press it. */
const runButton = ref<InstanceType<typeof RunButton> | null>(null)
// Choosing a tab shows the kept answer to its query, or asks where there is none. After the
// form has redrawn for the tab, so that the query is the new tab's own.
watch(mode, () => runButton.value?.send('kept'), { flush: 'post' })

const loading = computed(() => positions.loading.value || extended.loading.value || pheno.loading.value)

function submit() {
  if (isPhenomena.value) {
    pheno.run({ bodies: form.bodies, ...momentParams(moment) })
  } else if (isExtended.value) {
    extended.run({
      // A paired request is resolved as topocentric, so the ascendant leads the list.
      bodies: positionBodies(form.bodies, paired.value ? 'topo' : view.ps),
      ...momentParams(moment),
      ps: paired.value ? 'both' : view.ps,
      loc: onEarth.value ? prefs.loc : undefined,
      aya: ayaKey.value,
      sid: ayaKey.value ? 1 : undefined,
      // Every answer carries the speeds and the phenomena: the buttons only show or hide them.
      pheno: 1,
    })
  } else {
    positions.run({
      bodies: positionBodies(form.bodies, view.ps),
      ...momentParams(moment),
      ...viewParams(view),
      aya: ayaChoice.value.aya,
      sid: ayaChoice.value.sid ? 1 : undefined,
    })
  }
}
</script>

<template>
  <section class="view-page view-positions" :class="`is-${mode}`">

    <ControlPanel>
      <BodySelect v-model="form.bodies" view="positions" :perspective="view.ps" />
      <MomentFields :form="moment" />
      <ViewFields v-if="!isPhenomena" :form="view" :hide-cs="mode !== 'positions'" :location-required="isExtended && onEarth" />
      <template v-if="!isPhenomena && ayanamshaApplies(view.ps)">
        <AyanamshaFields v-if="mode === 'positions'" v-model="ayaChoice" show-sidereal />
        <AyanamshaSelect v-else v-model="ayaKey" />
      </template>
      <b-field v-if="isExtended" grouped group-multiline>
        <b-checkbox v-if="canPair" class="paired-views-toggle" size="is-small" v-model="form.paired" title="Each body is given twice: from the centre of the Earth and from your place">Geocentric and topocentric together</b-checkbox>
      </b-field>
      <RunButton ref="runButton" :loading="loading" @click="submit" />
    </ControlPanel>

    <InfoNote>{{ blurb }}</InfoNote>

    <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs positions-tabs">
      <b-tab-item :label="TABS[0]!.label" :icon="TABS[0]!.icon">
    <ResultPanel :data="positions.data.value" :error="positions.error.value" :loading="positions.loading.value" :last-url="positions.lastUrl.value">
      <template #default="{ data: res }">
        <PointsList v-if="(res as PositionsResult).points" :points="(res as PositionsResult).points!" :ayanamsha="(res as PositionsResult).ayanamshas[0]" />
        <AyanamshaList :ayanamshas="(res as PositionsResult).ayanamshas" />
        <b-table :data="(res as PositionsResult).bodies" striped narrowed>
          <b-table-column field="key" label="Body" v-slot="props"><BodyKey :value="props.row.key" /></b-table-column>
          <b-table-column :field="cols.first" :label="cols.firstLabel" v-slot="props">
            <DegreeValue v-if="cols.ecliptic" :value="props.row[cols.first]" />
            <template v-else>{{ round(props.row[cols.first]) }}°</template>
          </b-table-column>
          <b-table-column :field="cols.second" :label="cols.secondLabel" v-slot="props">{{ round(props.row[cols.second]) }}</b-table-column>
          <b-table-column :field="`${cols.first}_speed`" :label="`${cols.firstLabel} speed`" v-slot="props">{{ round(props.row[`${cols.first}_speed`]) }}</b-table-column>
          <b-table-column :field="`${cols.second}_speed`" :label="`${cols.secondLabel} speed`" v-slot="props">{{ round(props.row[`${cols.second}_speed`]) }}</b-table-column>
          <b-table-column field="dist" label="Distance" v-slot="props">{{ round(props.row.dist, 6) }}</b-table-column>
          <b-table-column field="dist_speed" label="Dist speed" v-slot="props">{{ round(props.row.dist_speed, 6) }}</b-table-column>
        </b-table>
      </template>
    </ResultPanel>
      </b-tab-item>
      <b-tab-item :label="TABS[1]!.label" :icon="TABS[1]!.icon">
    <ResultPanel :data="extended.data.value" :error="extended.error.value" :loading="extended.loading.value" :last-url="extended.lastUrl.value">
      <template #summary="{ data: res }">
        {{ isPaired ? 'geocentric and topocentric' : (res as ExtendedResult).ps }} ·
        <template v-if="(res as ExtendedResult).sidereal && (res as ExtendedResult).ayanamshas.length">
          sidereal longitude ({{ ayanamshaLabel((res as ExtendedResult).ayanamshas[0]) }}, {{ round((res as ExtendedResult).ayanamshas[0].value, 4) }}°)
        </template>
        <template v-else>tropical longitude</template>
        · angles in degrees, <template v-if="showSpeeds">speeds in °/day, </template>distance in AU
      </template>
      <template #default="{ data: res }">
        <PointsList v-if="(res as ExtendedResult).points" :points="(res as ExtendedResult).points!" :ayanamsha="(res as ExtendedResult).ayanamshas[0]" />
        <div class="extended-table-wrap">
          <div class="extended-columns buttons are-small">
            <b-button size="is-small" icon-left="speedometer" :type="showSpeeds ? 'is-primary' : undefined" :aria-pressed="showSpeeds" title="The daily speed of each coordinate, beside it" @click="showSpeeds = !showSpeeds">Speeds</b-button>
            <b-button
              size="is-small"
              icon-left="moon-waning-crescent"
              :type="showPheno ? 'is-primary' : undefined"
              :aria-pressed="showPheno"
              :disabled="!hasPheno"
              :title="hasPheno ? 'Phase, elongation, apparent size, magnitude and axial tilt of each body' : 'Phenomena are given for an observer on the Earth'"
              @click="showPheno = !showPheno"
            >
              Phenomena
            </b-button>
          </div>
        <b-table class="extended-table" :class="{ 'paired-views-table': isPaired }" :data="extendedRows" :striped="!isPaired" :row-class="extendedRowClass" narrowed scrollable>
          <b-table-column field="key" label="Body" v-slot="props"><BodyKey v-if="props.row.view !== 'topo'" :value="props.row.key" /></b-table-column>
          <b-table-column field="view" label="Seen from" :visible="isPaired" v-slot="props"><span class="paired-view-label">{{ VIEW_LABELS[props.row.view as 'geoc' | 'topo'] }}</span></b-table-column>
          <b-table-column field="lng" label="Longitude">
            <template #header><span title="Ecliptic longitude, by sign">Longitude</span></template>
            <template #default="props"><DegreeValue :value="props.row.lng" /></template>
          </b-table-column>
          <b-table-column
            v-for="column in extendedColumns"
            :key="column.field"
            :field="column.field"
            :label="column.label"
            numeric
            :cell-class="column.kind"
            :header-class="`is-turned ${column.kind}`"
            :visible="column.shown"
          >
            <template #header><span class="extended-table-head" :title="column.title">{{ column.label }}</span></template>
            <template #default="props"><span :title="fullValue(column, props.row)">{{ column.text(props.row) }}</span></template>
          </b-table-column>
        </b-table>
        </div>
      </template>
    </ResultPanel>
      </b-tab-item>
      <b-tab-item v-for="tab in CHART_TABS" :key="tab.mode" :label="tab.label" :icon="tab.icon">
        <ResultPanel :data="extended.data.value" :error="extended.error.value" :loading="extended.loading.value" :last-url="extended.lastUrl.value">
          <template #default="{ data: res }">
            <SkyChart v-if="mode === tab.mode" :bodies="chartBodies" :view="tab.view" :name-of="bodyName" :terrestrial="isTerrestrial(isPaired ? 'topo' : (res as ExtendedResult).ps)" :azimuth-from-north="(res as ExtendedResult).ps === 'local'" />
          </template>
        </ResultPanel>
      </b-tab-item>
      <b-tab-item :label="TABS[5]!.label" :icon="TABS[5]!.icon">
        <ResultPanel :data="pheno.data.value" :error="pheno.error.value" :loading="pheno.loading.value" :last-url="pheno.lastUrl.value">
          <template #default="{ data: res }">
            <b-table :data="(res as PhenoResult).bodies" striped narrowed class="phenomena-table">
              <b-table-column field="key" label="Body" v-slot="props"><BodyKey :value="props.row.key" /></b-table-column>
              <b-table-column field="phase_angle" label="Phase angle" v-slot="props">{{ round(props.row.phase_angle) }}</b-table-column>
              <b-table-column field="illuminated" label="Illuminated" v-slot="props">{{ formatPercent(props.row.illuminated, 1) }}</b-table-column>
              <b-table-column field="elongation" label="Elongation" v-slot="props">{{ round(props.row.elongation) }}</b-table-column>
              <b-table-column field="diameter" label="Diameter (arcsec)" v-slot="props">{{ round(props.row.diameter, 4) }}</b-table-column>
              <b-table-column field="magnitude" label="Magnitude" v-slot="props">{{ props.row.magnitude ?? '—' }}</b-table-column>
            </b-table>
          </template>
        </ResultPanel>
      </b-tab-item>
    </b-tabs>
  </section>
</template>
