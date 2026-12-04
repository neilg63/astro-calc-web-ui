<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEndpoint } from '../api/useEndpoint'
import { CORE_BODY_KEYS, useReferenceStore } from '../stores/reference'
import { usePreferencesStore } from '../stores/preferences'
import { ayanamshaApplies, momentParams, useAyanamshaChoice, useAyanamshaKey, useMomentForm, useViewForm, viewParams } from '../lib/queryForms'
import { perspective, positionBodies } from '../lib/perspectives'
import { ayanamshaLabel } from '../lib/zodiac'
import { coordColumns, round } from '../lib/format'
import AyanamshaFields from '../components/AyanamshaFields.vue'
import AyanamshaList from '../components/AyanamshaList.vue'
import AyanamshaSelect from '../components/AyanamshaSelect.vue'
import BodyKey from '../components/BodyKey.vue'
import BodySelect from '../components/BodySelect.vue'
import DegreeValue from '../components/DegreeValue.vue'
import MomentFields from '../components/MomentFields.vue'
import PointsList from '../components/PointsList.vue'
import ResultPanel from '../components/ResultPanel.vue'
import RunButton from '../components/RunButton.vue'
import ViewFields from '../components/ViewFields.vue'
import SkyChart from '../components/SkyChart.vue'
import { isTerrestrial } from '../lib/perspectives'
import type { Angles, AyanamshaValue, BodyPosition, ExtendedBodyPosition, GeoJson } from '../api/types'

/**
 * Several bodies at one moment, in two depths, each its own endpoint: positions in one
 * coordinate system (the default tab), and extended positions in all three systems. The
 * extended positions have two table tabs, without and with the speeds, and three drawings:
 * the ecliptic band, the whole-sky dome and the horizon panorama. One form serves every tab:
 * the bodies, the moment, the perspective and the place. Each tab is a pane holding its own
 * results. Choosing a tab sends its query, unless the answer to that very query is already
 * kept: see `RunMode` in `useEndpoint`.
 */
type Mode = 'positions' | 'extended' | 'extended_speeds' | 'ecliptic_band' | 'dome' | 'panorama'

const TABS: { mode: Mode; label: string; icon: string; blurb: string }[] = [
  { mode: 'positions', label: 'Positions', icon: 'map-marker-multiple', blurb: "Several bodies at one moment, in one coordinate system. From a place on the Earth's surface the ascendant leads the list." },
  { mode: 'extended', label: 'Extended', icon: 'table-large', blurb: 'Ecliptic, equatorial and horizontal coordinates together. On the Earth this needs a place; from other centres there is no horizon.' },
  { mode: 'extended_speeds', label: 'Ext. with speeds', icon: 'speedometer', blurb: 'Ecliptic, equatorial and horizontal coordinates, each with its daily speed. On the Earth this needs a place; from other centres there is no horizon.' },
  { mode: 'ecliptic_band', label: 'Ecliptic Band', icon: 'chart-scatter-plot', blurb: 'The bodies along the zodiac, ecliptic longitude against latitude, from the extended positions.' },
  { mode: 'dome', label: 'Sky Dome', icon: 'weather-night', blurb: 'The bodies on the whole sky, by azimuth and altitude, from the extended positions. This needs a place on the Earth.' },
  { mode: 'panorama', label: 'Horizon Panorama', icon: 'image-filter-hdr', blurb: 'The bodies round the horizon, azimuth against altitude, from the extended positions. This needs a place on the Earth.' },
]
/** The two table panes of extended positions: the same query, shown without and with the speeds. */
const EXTENDED_TABS = TABS.slice(1, 3)
/** The three drawings of the same query. */
const CHART_TABS: { mode: Mode; label: string; icon: string; view: 'dome' | 'panorama' | 'ecliptic' }[] = [
  { ...TABS[3]!, view: 'ecliptic' },
  { ...TABS[4]!, view: 'dome' },
  { ...TABS[5]!, view: 'panorama' },
]

const route = useRoute()
const router = useRouter()
const prefs = usePreferencesStore()
const reference = useReferenceStore()

/** The tab in force is in the address (`?tab=dome`), so that each can be linked to. */
const activeTab = computed({
  get: () => Math.max(TABS.findIndex((t) => t.mode === route.query.tab), 0),
  set: (index: number) => {
    const mode = TABS[index]?.mode ?? 'positions'
    router.replace({ query: { ...route.query, tab: mode === 'positions' ? undefined : mode } })
  },
})
const mode = computed<Mode>(() => TABS[activeTab.value]!.mode)
const blurb = computed(() => TABS[activeTab.value]!.blurb)

const moment = useMomentForm()
const view = useViewForm()
const form = reactive({ bodies: [...CORE_BODY_KEYS], paired: false })
/** Every tab but the first shows the extended positions. */
const isExtended = computed(() => activeTab.value >= 1)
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
}

const VIEW_LABELS = { geoc: 'Geocentric', topo: 'Topocentric' }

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

/** The button that sends the query, so that choosing a tab can press it. */
const runButton = ref<InstanceType<typeof RunButton> | null>(null)
// Choosing a tab shows the kept answer to its query, or asks where there is none. After the
// form has redrawn for the tab, so that the query is the new tab's own.
watch(mode, () => runButton.value?.send('kept'), { flush: 'post' })

const loading = computed(() => positions.loading.value || extended.loading.value)

function submit() {
  if (isExtended.value) {
    extended.run({
      // A paired request is resolved as topocentric, so the ascendant leads the list.
      bodies: positionBodies(form.bodies, paired.value ? 'topo' : view.ps),
      ...momentParams(moment),
      ps: paired.value ? 'both' : view.ps,
      loc: onEarth.value ? prefs.loc : undefined,
      aya: ayaKey.value,
      sid: ayaKey.value ? 1 : undefined,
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
    <p class="view-subtitle subtitle">{{ blurb }}</p>

    <div class="view-form box horizontal-form">
      <BodySelect v-model="form.bodies" :perspective="view.ps" />
      <MomentFields :form="moment" />
      <ViewFields :form="view" :hide-cs="mode !== 'positions'" :location-required="isExtended && onEarth" />
      <template v-if="ayanamshaApplies(view.ps)">
        <AyanamshaFields v-if="mode === 'positions'" v-model="ayaChoice" show-sidereal />
        <AyanamshaSelect v-else v-model="ayaKey" />
      </template>
      <b-field v-if="isExtended" grouped group-multiline>
        <b-checkbox v-if="canPair" class="paired-views-toggle" size="is-small" v-model="form.paired" title="Each body is given twice: from the centre of the Earth and from your place">Geocentric and topocentric together</b-checkbox>
      </b-field>
      <RunButton ref="runButton" :loading="loading" @click="submit" />
    </div>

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
      <b-tab-item v-for="tab in EXTENDED_TABS" :key="tab.mode" :label="tab.label" :icon="tab.icon">
    <ResultPanel :data="extended.data.value" :error="extended.error.value" :loading="extended.loading.value" :last-url="extended.lastUrl.value">
      <template #default="{ data: res }">
        <p class="result-summary">
          {{ isPaired ? 'geocentric and topocentric' : (res as ExtendedResult).ps }} ·
          <template v-if="(res as ExtendedResult).sidereal && (res as ExtendedResult).ayanamshas.length">
            sidereal longitude ({{ ayanamshaLabel((res as ExtendedResult).ayanamshas[0].name) }}, {{ round((res as ExtendedResult).ayanamshas[0].value, 4) }}°)
          </template>
          <template v-else>tropical longitude</template>
          · angles in degrees, <template v-if="tab.mode === 'extended_speeds'">speeds in °/day, </template>distance in AU
        </p>
        <PointsList v-if="(res as ExtendedResult).points" :points="(res as ExtendedResult).points!" :ayanamsha="(res as ExtendedResult).ayanamshas[0]" />
        <b-table :class="{ 'paired-views-table': isPaired }" :data="extendedRows" :striped="!isPaired" :row-class="extendedRowClass" narrowed scrollable>
          <b-table-column field="key" label="Body" v-slot="props"><BodyKey v-if="props.row.view !== 'topo'" :value="props.row.key" /></b-table-column>
          <b-table-column field="view" label="Seen from" :visible="isPaired" v-slot="props"><span class="paired-view-label">{{ VIEW_LABELS[props.row.view as 'geoc' | 'topo'] }}</span></b-table-column>
          <b-table-column field="lng" label="Longitude" v-slot="props"><DegreeValue :value="props.row.lng" /></b-table-column>
          <b-table-column field="lat" label="Latitude" numeric v-slot="props">{{ round(props.row.lat) }}</b-table-column>
          <b-table-column field="ras" label="Right asc." numeric v-slot="props">{{ round(props.row.ras) }}</b-table-column>
          <b-table-column field="dcl" label="Declination" numeric v-slot="props">{{ round(props.row.dcl) }}</b-table-column>
          <b-table-column field="azi" label="Azimuth" numeric :visible="hasHorizon" v-slot="props">{{ round(props.row.azi) }}</b-table-column>
          <b-table-column field="alt" label="Altitude" numeric :visible="hasHorizon" v-slot="props">{{ round(props.row.alt) }}</b-table-column>
          <b-table-column field="lng_speed" label="Lng speed" numeric :visible="tab.mode === 'extended_speeds'" v-slot="props">{{ round(props.row.lng_speed) }}</b-table-column>
          <b-table-column field="lat_speed" label="Lat speed" numeric :visible="tab.mode === 'extended_speeds'" v-slot="props">{{ round(props.row.lat_speed) }}</b-table-column>
          <b-table-column field="ras_speed" label="RA speed" numeric :visible="tab.mode === 'extended_speeds'" v-slot="props">{{ round(props.row.ras_speed) }}</b-table-column>
          <b-table-column field="dcl_speed" label="Decl speed" numeric :visible="tab.mode === 'extended_speeds'" v-slot="props">{{ round(props.row.dcl_speed) }}</b-table-column>
          <b-table-column field="azi_speed" label="Azi speed" numeric :visible="tab.mode === 'extended_speeds' && hasHorizon" v-slot="props">{{ round(props.row.azi_speed) }}</b-table-column>
          <b-table-column field="alt_speed" label="Alt speed" numeric :visible="tab.mode === 'extended_speeds' && hasHorizon" v-slot="props">{{ round(props.row.alt_speed) }}</b-table-column>
          <b-table-column field="dist" label="Distance" numeric v-slot="props">{{ round(props.row.dist, 6) }}</b-table-column>
          <b-table-column field="dist_speed" label="Dist speed" numeric :visible="tab.mode === 'extended_speeds'" v-slot="props">{{ round(props.row.dist_speed, 6) }}</b-table-column>
        </b-table>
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
    </b-tabs>
  </section>
</template>
