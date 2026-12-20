<script setup lang="ts">
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import { ayanamshaApplies, useAyanamshaKey } from '../lib/queryForms'
import { withBodySymbol } from '../lib/bodies'
import GlyphText from '../components/GlyphText.vue'
import RunButton from '../components/RunButton.vue'
import PerDaySelect from '../components/PerDaySelect.vue'
import { ayanamshaLabel } from '../lib/zodiac'
import { computed, reactive, ref } from 'vue'
import { useEndpoint } from '../api/useEndpoint'
import { CORE_BODY_KEYS, useReferenceStore } from '../stores/reference'
import { hourStartParams, sampleIndexAt, useMomentForm, useViewForm, viewLocation } from '../lib/queryForms'
import { isTerrestrial, observableBodies } from '../lib/perspectives'
import MomentFields from '../components/MomentFields.vue'
import ViewFields from '../components/ViewFields.vue'
import AyanamshaSelect from '../components/AyanamshaSelect.vue'
import BodySelect from '../components/BodySelect.vue'
import { initialBodies } from '../lib/bodySets'
import UtcTime from '../components/UtcTime.vue'
import ResultPanel from '../components/ResultPanel.vue'
import DegreeValue from '../components/DegreeValue.vue'
import TimelineWheel from '../components/TimelineWheel.vue'
import RowsPerPage from '../components/RowsPerPage.vue'
import { usePerPage } from '../lib/paging'
import { round } from '../lib/format'
import type { AyanamshaValue, GeoJson } from '../api/types'

const reference = useReferenceStore()
const moment = useMomentForm()
const view = useViewForm()
const aya = useAyanamshaKey(() => view.ps)
const form = reactive({
  bodies: initialBodies('longitude_timeline', CORE_BODY_KEYS),
  unit: 'days' as 'days' | 'years',
  amount: 30,
  // Hourly: fine enough for the wheel to show the Moon moving smoothly.
  pd: 24,
})

/** The wheel first, then the table. */
const activeTab = ref(0)

/** The rows-per-page setting, which this page's table follows and can change. */
const perPage = usePerPage()

interface TimelineItem {
  jd: number
  lng: number
  lng_speed: number
}

interface TimelineResult {
  date: unknown
  geo: GeoJson
  ps: string
  sidereal: boolean
  ayanamshas: AyanamshaValue[]
  bodies: { key: string; items: TimelineItem[] }[]
}

/** One sample of the series: a moment, and each body's longitude and its speed. */
interface Row {
  jd: number
  cells: Record<string, { lng: number; retrograde: boolean } | undefined>
}

const { data, error, loading, run, lastUrl } = useEndpoint<TimelineResult>('/timeline')

const columns = computed(() => data.value?.bodies.map((b) => b.key) ?? [])

/** The bodies' series share their moments, so sample `i` of each body makes row `i`. */
const rows = computed<Row[]>(() => {
  const bodies = data.value?.bodies ?? []
  const first = bodies[0]
  if (!first) return []
  return first.items.map((item, i) => ({
    jd: item.jd,
    cells: Object.fromEntries(
      bodies.map((b) => {
        const sample = b.items[i]
        return [b.key, sample && { lng: sample.lng, retrograde: sample.lng_speed < 0 }]
      }),
    ),
  }))
})

function bodyName(key: string): string {
  return reference.bodies.find((b) => b.key === key)?.name ?? key
}

/** The time asked for, as a Julian Day. The samples start at the top of its hour. */
const refTime = ref<number | null>(null)
/** The row in force at the reference time: the last at or before it. */
const referenceRow = computed(() => rows.value[sampleIndexAt(rows.value.map((r) => r.jd), refTime.value)] ?? null)

function submit() {
  const start = hourStartParams(moment)
  refTime.value = start.reference
  run({
    bodies: observableBodies(form.bodies, view.ps),
    ...start.params,
    cs: 'ecl',
    ps: view.ps,
    loc: viewLocation(view),
    pd: form.pd,
    days: form.unit === 'days' ? form.amount : undefined,
    years: form.unit === 'years' ? form.amount : undefined,
    aya: aya.value,
    sid: aya.value ? 1 : undefined,
  })
}

/** What the series is, for the line beside the choice of times: it holds for the wheel and the table. */
const summary = computed(() => {
  const res = data.value as TimelineResult | null
  if (!res) return ''
  const ayanamsha = res.sidereal ? res.ayanamshas[0] : undefined
  const zodiac = ayanamsha ? `sidereal (${ayanamshaLabel(ayanamsha)}, ${round(ayanamsha.value, 4)}°)` : 'tropical'
  return `${res.ps} · ${zodiac} · ${rows.value.length} samples`
})
</script>

<template>
  <section class="view-page view-longitude-timeline">

    <ControlPanel>
      <BodySelect v-model="form.bodies" view="longitude_timeline" :perspective="view.ps" />
      <MomentFields :form="moment" label="Start" />
      <ViewFields :form="view" hide-cs />
      <b-field grouped group-multiline>
        <b-field label="Span unit" label-position="on-border">
          <b-select size="is-small" v-model="form.unit">
            <option value="days">Days</option>
            <option value="years">Years</option>
          </b-select>
        </b-field>
        <b-field class="span-amount" :label="form.unit === 'days' ? 'Days' : 'Years'" :title="form.unit === 'days' ? 'Number of days' : 'Number of years'" label-position="on-border">
          <b-numberinput size="is-small" v-model="form.amount" :min="0" :controls="false" />
        </b-field>
        <PerDaySelect v-model="form.pd" />
      </b-field>
      <AyanamshaSelect v-if="ayanamshaApplies(view.ps)" v-model="aya" />
      <RunButton :loading="loading" @click="submit" />
    </ControlPanel>

    <InfoNote>Ecliptic longitudes over time: the bodies moving round the zodiac wheel, and side by side in a table. A retrograde longitude is marked ℞.</InfoNote>

    <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
      <template #summary>{{ summary }}<template v-if="refTime !== null"> · reference time <UtcTime :value="refTime" /></template></template>
      <template #default="{ data: res }">
        <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs longitude-timeline-tabs">
          <b-tab-item label="Wheel" icon="chart-donut">
            <TimelineWheel :bodies="(res as TimelineResult).bodies" :name-of="bodyName" :terrestrial="isTerrestrial((res as TimelineResult).ps)" :moment="refTime" :autoplay="activeTab === 0" />
          </b-tab-item>
          <b-tab-item label="Table" icon="table">
            <b-table :data="rows" striped narrowed scrollable :paginated="rows.length > perPage" :per-page="perPage" class="jd-table longitude-timeline-table" :row-class="(row: Row) => (row.jd === referenceRow?.jd ? 'is-selected' : '')">
              <template #bottom-left><RowsPerPage /></template>
          <b-table-column field="jd" label="Date-time" v-slot="props"><UtcTime :value="props.row.jd" /></b-table-column>
          <b-table-column v-for="key in columns" :key="key" :label="withBodySymbol(key, bodyName(key))">
            <template #header><GlyphText :text="withBodySymbol(key, bodyName(key))" /></template>
            <template #default="props">
            <span v-if="props.row.cells[key]" :class="{ 'is-retrograde': props.row.cells[key].retrograde }" :title="props.row.cells[key].retrograde ? 'Retrograde' : undefined">
              <DegreeValue :value="props.row.cells[key].lng" /><template v-if="props.row.cells[key].retrograde"> ℞</template>
            </span>
            <template v-else>—</template>
            </template>
          </b-table-column>
            </b-table>
          </b-tab-item>
        </b-tabs>
      </template>
    </ResultPanel>
  </section>
</template>
