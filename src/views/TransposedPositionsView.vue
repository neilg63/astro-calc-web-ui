<script setup lang="ts">
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import BodyKey from '../components/BodyKey.vue'
import RunButton from '../components/RunButton.vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { withBodySymbol } from '../lib/bodies'
import { useEndpoint } from '../api/useEndpoint'
import { useReferenceStore } from '../stores/reference'
import { historicParams, momentParams, useHistoricForm, useMomentForm, useSolarRef } from '../lib/queryForms'
import SolarRefSelect from '../components/SolarRefSelect.vue'
import SolarRefNote from '../components/SolarRefNote.vue'
import { usePreferencesStore } from '../stores/preferences'
import { TRANSPOSED_BODY_KEYS, type TransposedPerspective } from '../lib/transposed'
import MomentFields from '../components/MomentFields.vue'
import LocationFields from '../components/LocationFields.vue'
import HistoricFields from '../components/HistoricFields.vue'
import BodySelect from '../components/BodySelect.vue'
import { initialBodies } from '../lib/bodySets'
import ResultPanel from '../components/ResultPanel.vue'
import DegreeValue from '../components/DegreeValue.vue'
import PointsList from '../components/PointsList.vue'
import PointsTable from '../components/PointsTable.vue'
import UtcTime from '../components/UtcTime.vue'
import { round } from '../lib/format'
import type { RiseSetDay, SolarRefHead, TransposedHead, TransposedPosition, TransposedTransitsForBody } from '../api/types'
import GlyphText from '../components/GlyphText.vue'

/**
 * Where bodies stood at a historic moment, held as fixed points of the zodiac, in two panes:
 * their positions in the sky of another moment and place, and their risings, settings and
 * meridian transits there day by day. Choosing a tab sends its query, unless the answer to
 * that very query is already kept: see `RunMode` in `useEndpoint`.
 */
const TABS = [
  { key: 'positions', label: 'Positions', icon: 'transfer' },
  { key: 'transits', label: 'Transits', icon: 'calendar-arrow-right' },
] as const
type TabKey = (typeof TABS)[number]['key']

const route = useRoute()
const router = useRouter()
/** The tab in force is in the address (`?tab=transits`), so that each can be linked to. */
const activeTab = computed({
  get: () => Math.max(TABS.findIndex((t) => t.key === route.query.tab), 0),
  set: (index: number) => {
    router.replace({ query: { ...route.query, tab: index > 0 ? TABS[index]?.key : undefined } })
  },
})
const tab = computed<TabKey>(() => TABS[activeTab.value]!.key)

const reference = useReferenceStore()
const prefs = usePreferencesStore()
const moment = useMomentForm()
const historic = useHistoricForm()
const form = reactive({
  bodies: initialBodies('transposed_positions', TRANSPOSED_BODY_KEYS),
  ps: 'topo' as TransposedPerspective,
  /** The Positions pane: whether the speeds are shown. */
  speeds: false,
  /** The Transits pane: the days after and before the moment. */
  days: 1,
  pdays: 0,
})

interface TransposedPositionsResult extends TransposedHead {
  bodies: TransposedPosition[]
}
interface TransposedTransitsResult extends TransposedHead, SolarRefHead {
  days: number
  pdays: number
  horizon_alt: number
  bodies: TransposedTransitsForBody[]
}

const solarRef = useSolarRef()

const positionsQuery = useEndpoint<TransposedPositionsResult>('/transposed-positions')
const transitsQuery = useEndpoint<TransposedTransitsResult>('/transposed-transits')
const loading = computed(() => (tab.value === 'positions' ? positionsQuery.loading.value : transitsQuery.loading.value))

const rows = computed<TransposedPosition[]>(() => positionsQuery.data.value?.bodies ?? [])

/** The body on show in the Transits pane. */
const bodyTab = ref(0)
watch(transitsQuery.data, (res) => {
  if (bodyTab.value >= (res?.bodies.length ?? 0)) bodyTab.value = 0
})

function bodyName(key: string): string {
  return reference.bodies.find((b) => b.key === key)?.name ?? key
}

/** Why a day has neither a rise nor a set: the point stays above or below the horizon. */
function dayNote(day: RiseSetDay): string {
  if (day.rise !== null || day.set !== null) return ''
  if (day.alt_min > 0) return 'up all day'
  if (day.alt_max < 0) return 'down all day'
  return ''
}

/** The button that sends the query, so that choosing a tab can press it. */
const runButton = ref<InstanceType<typeof RunButton> | null>(null)
// Choosing a tab shows the kept answer, or asks where there is none.
watch(activeTab, () => runButton.value?.send('kept'), { flush: 'post' })

function submit() {
  const shared = {
    bodies: form.bodies,
    ...momentParams(moment),
    loc: prefs.loc,
    ...historicParams(historic, form.ps === 'topo'),
    ps: form.ps,
  }
  if (tab.value === 'positions') positionsQuery.run(shared)
  else transitsQuery.run({ ...shared, days: form.days, pdays: form.pdays, ref: solarRef.key || undefined })
}
</script>

<template>
  <section class="view-page view-transposed-positions">
    <ControlPanel>
      <BodySelect v-model="form.bodies" view="transposed_positions" />
      <MomentFields :form="moment" />
      <LocationFields />
      <HistoricFields :form="historic" :hide-place="form.ps !== 'topo'" />
      <b-field label="Perspective" label-position="on-border">
        <b-select size="is-small" v-model="form.ps">
          <option value="topo">Topocentric</option>
          <option value="geo">Geocentric</option>
        </b-select>
      </b-field>
      <b-field v-if="tab === 'positions'">
        <b-checkbox size="is-small" v-model="form.speeds">Show speeds</b-checkbox>
      </b-field>
      <b-field v-else label="Days" grouped group-multiline>
        <b-field label="Before" label-position="on-border">
          <b-numberinput size="is-small" v-model="form.pdays" :min="0" :step="1" :controls="false" />
        </b-field>
        <b-field label="After" label-position="on-border">
          <b-numberinput size="is-small" v-model="form.days" :min="0" :step="1" :controls="false" />
        </b-field>
        <SolarRefSelect v-model="solarRef.key" label="Days start at" />
      </b-field>
      <RunButton ref="runButton" :loading="loading" @click="submit" />
    </ControlPanel>

    <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs transposed-tabs">
      <b-tab-item :label="TABS[0].label" :icon="TABS[0].icon">
        <InfoNote>
          Where bodies stood at a historic moment, held as fixed points of the zodiac and placed in the sky of another moment and place.
        </InfoNote>
        <ResultPanel :data="positionsQuery.data.value" :error="positionsQuery.error.value" :loading="positionsQuery.loading.value" :last-url="positionsQuery.lastUrl.value">
          <template #summary="{ data: res }">
            {{ (res as TransposedPositionsResult).ps }} · positions of <UtcTime :value="(res as TransposedPositionsResult).historic_date" /> in the sky of
            <UtcTime :value="(res as TransposedPositionsResult).date" /> · tropical longitude · angles in degrees, speeds in °/day
          </template>
          <template #default="{ data: res }">
            <PointsList v-if="(res as TransposedPositionsResult).points" :points="(res as TransposedPositionsResult).points!" title="Points at the moment" />
            <PointsList v-if="(res as TransposedPositionsResult).historic_points" :points="(res as TransposedPositionsResult).historic_points!" title="Historic points" />
            <b-table :data="rows" striped narrowed scrollable>
              <b-table-column field="source" label="Source body" v-slot="props"><BodyKey :value="props.row.source" /></b-table-column>
              <b-table-column field="lng" label="Longitude" v-slot="props"><DegreeValue :value="props.row.lng" /></b-table-column>
              <b-table-column field="lat" label="Latitude" numeric v-slot="props">{{ round(props.row.lat) }}</b-table-column>
              <b-table-column field="ras" label="Right asc." numeric v-slot="props">{{ round(props.row.ras) }}</b-table-column>
              <b-table-column field="dcl" label="Declination" numeric v-slot="props">{{ round(props.row.dcl) }}</b-table-column>
              <b-table-column field="azi" label="Azimuth" numeric v-slot="props">{{ round(props.row.azi) }}</b-table-column>
              <b-table-column field="alt" label="Altitude" numeric v-slot="props">{{ round(props.row.alt) }}</b-table-column>
              <b-table-column field="azi_speed" label="Azi speed" numeric :visible="form.speeds" v-slot="props">{{ round(props.row.azi_speed) }}</b-table-column>
              <b-table-column field="alt_speed" label="Alt speed" numeric :visible="form.speeds" v-slot="props">{{ round(props.row.alt_speed) }}</b-table-column>
            </b-table>
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item :label="TABS[1].label" :icon="TABS[1].icon">
        <InfoNote>
          Rise, set and meridian transits of the points where bodies stood at a historic moment, for each local day at another place.
        </InfoNote>
        <ResultPanel :data="transitsQuery.data.value" :error="transitsQuery.error.value" :loading="transitsQuery.loading.value" :last-url="transitsQuery.lastUrl.value">
          <template #summary="{ data: res }">
            {{ (res as TransposedTransitsResult).ps }} · positions of <UtcTime :value="(res as TransposedTransitsResult).historic_date" /> ·
            horizon: {{ round((res as TransposedTransitsResult).horizon_alt, 2) }}°
            <template v-if="(res as TransposedTransitsResult).ref"> · days <SolarRefNote :result="(res as TransposedTransitsResult)" /></template>
          </template>
          <template #default="{ data: res }">
            <b-tabs v-model="bodyTab" size="is-small" :animated="false" class="rise-sets-tabs">
              <b-tab-item v-for="body in (res as TransposedTransitsResult).bodies" :key="body.key" :label="withBodySymbol(body.source, bodyName(body.source))"><template #header><span><GlyphText :text="withBodySymbol(body.source, bodyName(body.source))" /></span></template>
                <p class="result-summary">
                  Longitude <DegreeValue :value="body.lng" /> · latitude {{ round(body.lat) }}°
                </p>
                <b-table :data="body.days" striped narrowed class="jd-table">
                  <b-table-column field="day_start" label="Day start" v-slot="props"><UtcTime :value="props.row.day_start" /></b-table-column>
                  <b-table-column field="rise" label="Rise" v-slot="props"><UtcTime :value="props.row.rise" /></b-table-column>
                  <b-table-column field="mc" label="MC (upper transit)" v-slot="props"><UtcTime :value="props.row.mc" /></b-table-column>
                  <b-table-column field="set" label="Set" v-slot="props"><UtcTime :value="props.row.set" /></b-table-column>
                  <b-table-column field="ic" label="IC (lower transit)" v-slot="props"><UtcTime :value="props.row.ic" /></b-table-column>
                  <b-table-column field="alt_min" label="Alt min" numeric v-slot="props">{{ round(props.row.alt_min, 3) }}°</b-table-column>
                  <b-table-column field="alt_max" label="Alt max" numeric v-slot="props">{{ round(props.row.alt_max, 3) }}°</b-table-column>
                  <b-table-column label="Note" v-slot="props">
                    <b-tag v-if="dayNote(props.row)" size="is-small" :type="props.row.alt_min > 0 ? 'is-warning' : 'is-dark'">{{ dayNote(props.row) }}</b-tag>
                  </b-table-column>
                </b-table>
              </b-tab-item>
            </b-tabs>
            <div v-if="(res as TransposedTransitsResult).points" class="points-columns">
              <PointsTable :points="(res as TransposedTransitsResult).points!" title="Points at the moment" />
              <PointsTable v-if="(res as TransposedTransitsResult).historic_points" :points="(res as TransposedTransitsResult).historic_points!" title="Historic points" />
            </div>
          </template>
        </ResultPanel>
      </b-tab-item>
    </b-tabs>
  </section>
</template>
