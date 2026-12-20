<script setup lang="ts">
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import { usePerPage } from '../lib/paging'
import RowsPerPage from '../components/RowsPerPage.vue'
import { withBodySymbol } from '../lib/bodies'
import RunButton from '../components/RunButton.vue'
import PerDaySelect from '../components/PerDaySelect.vue'
import { computed, reactive, ref, watch } from 'vue'
import { useEndpoint } from '../api/useEndpoint'
import { CORE_BODY_KEYS, useReferenceStore } from '../stores/reference'
import { ayanamshaApplies, sampleIndexAt, spanStartParams, useAyanamshaChoice, useMomentForm, useSolarRef, useViewForm, viewLocation, viewParams } from '../lib/queryForms'
import SolarRefSelect from '../components/SolarRefSelect.vue'
import SolarRefNote from '../components/SolarRefNote.vue'
import MomentFields from '../components/MomentFields.vue'
import ViewFields from '../components/ViewFields.vue'
import AyanamshaFields from '../components/AyanamshaFields.vue'
import AyanamshaList from '../components/AyanamshaList.vue'
import BodySelect from '../components/BodySelect.vue'
import { initialBodies } from '../lib/bodySets'
import UtcTime from '../components/UtcTime.vue'
import ResultPanel from '../components/ResultPanel.vue'
import DegreeValue from '../components/DegreeValue.vue'
import TimelineWheel from '../components/TimelineWheel.vue'
import { isTerrestrial, observableBodies } from '../lib/perspectives'
import { coordColumns, round } from '../lib/format'
import type { AyanamshaValue, GeoJson, SolarRefHead } from '../api/types'
import GlyphText from '../components/GlyphText.vue'

const reference = useReferenceStore()
const moment = useMomentForm()
const view = useViewForm()
// The shared choice; tropical while the perspective is away from the Earth.
const aya = useAyanamshaChoice(() => view.ps)
const bodies = reactive({ keys: initialBodies('timeline', CORE_BODY_KEYS) })
const span = reactive({ unit: 'days' as 'days' | 'years', amount: 15, pd: 2 })
// The Sun crosses the meridian of a place on the Earth: there is no such start from another centre.
const solarRef = useSolarRef()
const refKey = computed(() => (ayanamshaApplies(view.ps) ? solarRef.key : ''))

interface TimelineItem {
  lng: number
  lat: number
  lng_speed: number
  lat_speed: number
  dist: number
  dist_speed: number
  jd: number
}

interface TimelineBody {
  key: string
  items: TimelineItem[]
}

interface TimelineResult extends SolarRefHead {
  date: unknown
  geo: GeoJson
  cs: string
  ps: string
  span: number
  unit: string
  per_unit: number
  sidereal: boolean
  ayanamshas: AyanamshaValue[]
  bodies: TimelineBody[]
}

const { data, error, loading, run, lastUrl } = useEndpoint<TimelineResult>('/timeline')
/** The angle columns follow the coordinate system of the response. */
const cols = computed(() => coordColumns(data.value?.cs))

/** The wheel first, where there is one, then one tab per body, as on the Rise / Set by Day page. */
const activeTab = ref(0)
watch(data, (res) => {
  // The wheel is one tab more than the bodies, where there is one.
  if (activeTab.value >= (res?.bodies.length ?? 0) + (coordColumns(res?.cs).ecliptic ? 1 : 0)) activeTab.value = 0
})

function bodyName(key: string): string {
  return reference.bodies.find((b) => b.key === key)?.name ?? key
}

/** The time asked for, as a Julian Day. The samples start at the top of its hour. */
const refTime = ref<number | null>(null)
/** The time of the sample in force at the reference time: the last at or before it. */
const referenceJd = computed(() => {
  const jds = data.value?.bodies[0]?.items.map((i) => i.jd) ?? []
  return jds[sampleIndexAt(jds, refTime.value)] ?? null
})

function submit() {
  const start = spanStartParams(moment, refKey.value)
  refTime.value = start.reference
  run({
    bodies: observableBodies(bodies.keys, view.ps),
    ...start.params,
    ...viewParams(view),
    // A crossing of the meridian is that of a place.
    loc: viewLocation(view, refKey.value !== ''),
    aya: aya.value.aya,
    sid: aya.value.sid ? 1 : undefined,
    pd: span.pd,
    days: span.unit === 'days' ? span.amount : undefined,
    years: span.unit === 'years' ? span.amount : undefined,
  })
}

/** Rows on a page of the tables: the setting, which also hides the pagination of a short table. */
const perPage = usePerPage()
</script>

<template>
  <section class="view-page view-timeline">

  <ControlPanel>
    <BodySelect v-model="bodies.keys" view="timeline" :perspective="view.ps" />
    <MomentFields :form="moment" label="Start" />
    <ViewFields :form="view" />
    <AyanamshaFields v-if="ayanamshaApplies(view.ps)" v-model="aya" show-sidereal />
    <b-field grouped group-multiline>
      <b-field label="Span unit" label-position="on-border">
        <b-select size="is-small" v-model="span.unit">
          <option value="days">Days</option>
          <option value="years">Years</option>
        </b-select>
      </b-field>
      <b-field class="span-amount" :label="span.unit === 'days' ? 'Days' : 'Years'" :title="span.unit === 'days' ? 'Number of days' : 'Number of years'" label-position="on-border">
        <b-numberinput size="is-small" v-model="span.amount" :min="0" :controls="false" />
      </b-field>
      <PerDaySelect v-model="span.pd" />
      <SolarRefSelect v-if="ayanamshaApplies(view.ps)" v-model="solarRef.key" />
    </b-field>
    <RunButton :loading="loading" @click="submit" />
  </ControlPanel>

  <InfoNote>A series of positions over time, sampled a set number of times a day over a span of days or years.</InfoNote>

  <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
    <template v-if="refTime !== null" #summary="{ data: res }">Reference time <UtcTime :value="refTime" /> · samples <SolarRefNote v-if="(res as TimelineResult).ref" :result="(res as TimelineResult)" /><template v-else>from the top of that hour (UTC)</template></template>
    <template #default>
      <AyanamshaList :ayanamshas="(data as TimelineResult).ayanamshas" />
      <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs">
        <!-- The wheel shows ecliptic longitudes, so it is offered only for those. -->
        <b-tab-item v-if="cols.ecliptic" label="Wheel" icon="chart-donut">
          <TimelineWheel :bodies="(data as TimelineResult).bodies" :name-of="bodyName" :terrestrial="isTerrestrial((data as TimelineResult).ps)" :moment="refTime" />
        </b-tab-item>
        <b-tab-item v-for="body in (data as TimelineResult).bodies" :key="body.key" :label="withBodySymbol(body.key, bodyName(body.key))"><template #header><span><GlyphText :text="withBodySymbol(body.key, bodyName(body.key))" /></span></template>
          <b-table :data="body.items" striped narrowed :paginated="body.items.length > perPage" :per-page="perPage" class="jd-table" :row-class="(row: TimelineItem) => (row.jd === referenceJd ? 'is-selected' : '')">
            <template #bottom-left><RowsPerPage /></template>
            <b-table-column field="jd" label="Date-time" v-slot="props"><UtcTime :value="props.row.jd" /></b-table-column>
            <b-table-column :field="cols.first" :label="cols.firstLabel" v-slot="props">
              <DegreeValue v-if="cols.ecliptic" :value="props.row[cols.first]" />
              <template v-else>{{ round(props.row[cols.first]) }}°</template>
            </b-table-column>
            <b-table-column :field="cols.second" :label="cols.secondLabel" v-slot="props">{{ round(props.row[cols.second]) }}</b-table-column>
            <b-table-column :field="`${cols.first}_speed`" :label="`${cols.firstLabel} speed`" v-slot="props">{{ round(props.row[`${cols.first}_speed`]) }}</b-table-column>
            <b-table-column field="dist" label="Distance" v-slot="props">{{ round(props.row.dist, 6) }}</b-table-column>
          </b-table>
        </b-tab-item>
      </b-tabs>
    </template>
  </ResultPanel>
  </section>
</template>
