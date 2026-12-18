<script setup lang="ts">
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import { usePerPage } from '../lib/paging'
import RowsPerPage from '../components/RowsPerPage.vue'
import RunButton from '../components/RunButton.vue'
import PerDaySelect from '../components/PerDaySelect.vue'
import { computed, reactive, ref } from 'vue'
import { useEndpoint } from '../api/useEndpoint'
import { sampleIndexAt, spanStartParams, useMomentForm, useSolarRef } from '../lib/queryForms'
import SolarRefSelect from '../components/SolarRefSelect.vue'
import SolarRefNote from '../components/SolarRefNote.vue'
import { solarRefName } from '../lib/lexicon'
import MomentFields from '../components/MomentFields.vue'
import LocationFields from '../components/LocationFields.vue'
import ResultPanel from '../components/ResultPanel.vue'
import { round } from '../lib/format'
import DegreeValue from '../components/DegreeValue.vue'
import PointsTable from '../components/PointsTable.vue'
import UtcTime from '../components/UtcTime.vue'
import AscendantDial from '../components/AscendantDial.vue'
import { currentPlace, usePreferencesStore } from '../stores/preferences'
import type { Angles, GeoJson, Moment, SolarRefHead } from '../api/types'

const moment = useMomentForm()
const prefs = usePreferencesStore()
// Half-hourly: fine enough for the dial to place each sign's rising to the minute.
const form = reactive({ days: 8, pdays: 1, pd: 48 })
const activeTab = ref(0)
const solarRef = useSolarRef()

interface AscendantSample {
  jd: number
  lng: number
}

interface AscendantTimelineResult extends SolarRefHead {
  date: Moment
  geo: GeoJson
  days: number
  pdays: number
  pd: number
  points: Angles
  ascendants: AscendantSample[]
}

const { data, error, loading, run, lastUrl } = useEndpoint<AscendantTimelineResult>('/ascendant-timeline')

/** The time asked for, as a Julian Day. The samples start at the top of its hour. */
const reference = ref<number | null>(null)

/** The sample in force at the reference time: the last at or before it. */
const referenceRow = computed(() => {
  const list = data.value?.ascendants ?? []
  return list[sampleIndexAt(list.map((s) => s.jd), reference.value)] ?? null
})

/** The place named on the dial: the stored one where the result is for it, otherwise its coordinates. */
function placeCaption(geo: GeoJson): string {
  const named = currentPlace(prefs)?.text
  if (named && prefs.loc.startsWith(`${geo.lat},${geo.lng}`)) return named
  return `${Math.abs(geo.lat).toFixed(2)}°${geo.lat < 0 ? 'S' : 'N'} ${Math.abs(geo.lng).toFixed(2)}°${geo.lng < 0 ? 'W' : 'E'}`
}

function submit() {
  const start = spanStartParams(moment, solarRef.key)
  reference.value = start.reference
  run({ ...start.params, loc: prefs.loc, days: form.days, pdays: form.pdays, pd: form.pd })
}

/** Rows on a page of the tables: the setting, which also hides the pagination of a short table. */
const perPage = usePerPage()
</script>

<template>
  <section class="view-page view-ascendant-timeline">

    <ControlPanel>
      <MomentFields :form="moment" />
      <LocationFields />
      <b-field label="Days" grouped group-multiline>
        <b-field label="Before" label-position="on-border">
          <b-numberinput size="is-small" v-model="form.pdays" :min="0" step="any" :controls="false" />
        </b-field>
        <b-field label="After" label-position="on-border">
          <b-numberinput size="is-small" v-model="form.days" :min="0" step="any" :controls="false" />
        </b-field>
        <PerDaySelect v-model="form.pd" :options="[24, 48, 96]" />
        <SolarRefSelect v-model="solarRef.key" label="Counted from" />
      </b-field>
      <RunButton :loading="loading" @click="submit" />
    </ControlPanel>

    <InfoNote>The ascendant at even steps around a moment, with the chart points of the moment itself.</InfoNote>

    <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
      <template #summary="{ data: res }">
        {{ (res as AscendantTimelineResult).ascendants.length }} samples · {{ (res as AscendantTimelineResult).pd }} per day ·
        {{ (res as AscendantTimelineResult).pdays }} days before to {{ (res as AscendantTimelineResult).days }} days after
        <SolarRefNote v-if="(res as AscendantTimelineResult).ref" :result="(res as AscendantTimelineResult)" /><UtcTime v-else :value="(res as AscendantTimelineResult).date" />
        <template v-if="reference !== null"> · reference time <UtcTime :value="reference" /></template>
      </template>
      <template #default="{ data: res }">
        <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs ascendant-timeline-tabs">
          <b-tab-item label="Dial" icon="clock-outline">
            <AscendantDial :samples="(res as AscendantTimelineResult).ascendants" :moment="reference" :caption="placeCaption((res as AscendantTimelineResult).geo)" />
          </b-tab-item>
          <b-tab-item label="Table" icon="table">
            <b-table :data="(res as AscendantTimelineResult).ascendants" striped narrowed :paginated="((res as AscendantTimelineResult).ascendants).length > perPage" :per-page="perPage" class="jd-table" :row-class="(row: AscendantSample) => (row.jd === referenceRow?.jd ? 'is-selected' : '')">
              <template #bottom-left><RowsPerPage /></template>
              <b-table-column field="jd" label="Date-time" v-slot="props"><UtcTime :value="props.row.jd" /></b-table-column>
              <b-table-column field="lng" label="Ascendant" v-slot="props"><DegreeValue :value="props.row.lng" /></b-table-column>
              <b-table-column field="lng" label="Degrees °" numeric v-slot="props">{{ round(props.row.lng, 6) }}</b-table-column>
            </b-table>
          </b-tab-item>
        </b-tabs>
        <div class="points-columns">
          <PointsTable :points="(res as AscendantTimelineResult).points" :title="(res as AscendantTimelineResult).ref ? `Points at ${solarRefName((res as AscendantTimelineResult).ref!).toLowerCase()}` : 'Points at the top of the hour'" paired />
        </div>
      </template>
    </ResultPanel>
  </section>
</template>
