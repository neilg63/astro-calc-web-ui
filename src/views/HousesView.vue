<script setup lang="ts">
import { LEXICON } from '../lib/lexicon'
import ControlPanel from '../components/ControlPanel.vue'
import RunButton from '../components/RunButton.vue'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEndpoint } from '../api/useEndpoint'
import { momentParams, useAyanamshaKey, useMomentForm } from '../lib/queryForms'
import { ayanamshaLabel } from '../lib/zodiac'
import { fullHouseName, shortHouseName } from '../lib/houses'
import MomentFields from '../components/MomentFields.vue'
import LocationFields from '../components/LocationFields.vue'
import AyanamshaSelect from '../components/AyanamshaSelect.vue'
import AyanamshaList from '../components/AyanamshaList.vue'
import PointsList from '../components/PointsList.vue'
import PointsTable from '../components/PointsTable.vue'
import HouseDial from '../components/HouseDial.vue'
import HouseSystemSelect from '../components/HouseSystemSelect.vue'
import ResultPanel from '../components/ResultPanel.vue'
import DegreeValue from '../components/DegreeValue.vue'
import { useReferenceStore } from '../stores/reference'
import { usePreferencesStore } from '../stores/preferences'
import type { Angles, AyanamshaValue, GeoJson, HouseSet } from '../api/types'

/**
 * The houses of a moment and place, and its chart points, in three panes of one result: a
 * dial that shows one system at a time (the first, shown by default), the cusps of each
 * system under a line of the points, and the points on their own with the ascendant at the head. The houses endpoint gives both, so both panes share its answer.
 * Choosing a tab sends the query, unless the answer to that very query is already kept: see
 * `RunMode` in `useEndpoint`.
 */
const TABS = [
  { key: 'dial', label: 'House Dial', icon: 'chart-donut' },
  { key: 'houses', label: 'Houses', icon: 'view-dashboard-outline' },
  { key: 'points', label: 'Sky Points', icon: 'arrow-up-bold-circle-outline' },
]
const route = useRoute()
const router = useRouter()
/** The tab in force is in the address (`?tab=points`), so that each can be linked to. */
const activeTab = computed({
  get: () => Math.max(TABS.findIndex((t) => t.key === route.query.tab), 0),
  set: (index: number) => {
    router.replace({ query: { ...route.query, tab: index > 0 ? TABS[index]?.key : undefined } })
  },
})

const moment = useMomentForm()
const prefs = usePreferencesStore()
// The shared choice: '' for tropical cusps.
const aya = useAyanamshaKey()
const reference = useReferenceStore()
const systems = reactive({ codes: [] as string[] })
// Every system is selected to begin with, once the list has come from the API.
const stop = watch(
  () => reference.houseSystems,
  (list) => {
    if (!list.length) return
    if (!systems.codes.length) {
      systems.codes = list.map((h) => h.code)
      // After a reload the list arrives once the page is up: only now is its query known.
      nextTick(() => runButton.value?.open())
    }
    queueMicrotask(() => stop())
  },
  { immediate: true },
)

interface HousesResult {
  date: unknown
  geo: GeoJson
  sidereal: boolean
  ayanamsha: AyanamshaValue | null
  angles: Angles
  sets: HouseSet[]
}

const { data, error, loading, run, lastUrl } = useEndpoint<HousesResult>('/houses')

/** The ayanamsha of the result on screen, or null when its cusps are tropical. */
const applied = computed<AyanamshaValue | null>(() => (data.value?.sidereal ? (data.value.ayanamsha ?? null) : null))

/** Columns of the table: one for each of twelve houses. */
const HOUSE_COLUMNS = 12

/**
 * The cusps that belong in a column: one for a twelve-house system, and three for the 36
 * Gauquelin sectors, which fill the table three to a cell. Each comes with its number.
 */
function cellCusps(set: HouseSet, column: number): { number: number; value: number }[] {
  const per = Math.max(1, Math.round(set.cusps.length / HOUSE_COLUMNS))
  return set.cusps.slice((column - 1) * per, column * per).map((value, k) => ({ number: (column - 1) * per + k + 1, value }))
}

/** The systems that are undefined at this latitude, shown as another. */
const fallbacks = computed(() => (data.value?.sets ?? []).filter((set) => set.fallback))

/** Degrees to take from a tropical point to put it in the zodiac of the cusps. */
const shift = computed(() => applied.value?.value ?? 0)

function systemName(code: string): string {
  return reference.houseSystems.find((h) => h.code === code)?.name ?? code
}

/** The button that sends the query, so that choosing a tab can press it. */
const runButton = ref<InstanceType<typeof RunButton> | null>(null)
// Choosing a tab shows the kept answer, or asks where there is none.
watch(activeTab, () => runButton.value?.send('kept'), { flush: 'post' })

function submit() {
  // With `aya` the API returns sidereal cusps; the angles stay tropical.
  run({ ...momentParams(moment), loc: prefs.loc, hsys: systems.codes, aya: aya.value || undefined })
}
</script>

<template>
  <section class="view-page view-houses">
  <ControlPanel>
    <MomentFields :form="moment" />
    <LocationFields />
    <HouseSystemSelect v-model="systems.codes" />
    <AyanamshaSelect v-model="aya" />
    <RunButton ref="runButton" :loading="loading" @click="submit" />
  </ControlPanel>

  <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs houses-tabs">
    <b-tab-item :label="TABS[0]!.label" :icon="TABS[0]!.icon">
      <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
        <template #summary>Cusps are {{ applied ? `sidereal (${ayanamshaLabel(applied)})` : 'tropical' }}</template>
        <template #default="{ data: res }">
          <HouseDial :sets="(res as HousesResult).sets" :ascendant="(res as HousesResult).angles.ascendant - shift" :mc="(res as HousesResult).angles.mc - shift" />
        </template>
      </ResultPanel>
    </b-tab-item>
    <b-tab-item :label="TABS[1]!.label" :icon="TABS[1]!.icon">
  <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
    <template #summary>Cusps are {{ applied ? `sidereal (${ayanamshaLabel(applied)})` : 'tropical' }}</template>
    <template #default="{ data: res }">
      <PointsList :points="(res as HousesResult).angles" :ayanamsha="applied" />
      <AyanamshaList :ayanamshas="applied ? [applied] : []" />
      <!-- A row per system and a column per house. The 36 Gauquelin sectors go three to a cell. -->
      <b-table :data="(res as HousesResult).sets" striped narrowed class="houses-table" :row-class="(row: HouseSet) => (row.cusps.length > HOUSE_COLUMNS ? 'is-sectors' : '')">
        <b-table-column field="name" label="System" sticky v-slot="props">
          <b-tooltip
            :label="`${fullHouseName(props.row)} (${props.row.cusps.length} houses)${props.row.fallback ? ` · not defined here: ${systemName(props.row.fallback)} used` : ''}`"
            position="is-right"
            dashed
            class="houses-table-system"
          >
            {{ shortHouseName(props.row) }}<span v-if="props.row.fallback" class="houses-table-fallback">*</span>
          </b-tooltip>
        </b-table-column>
        <b-table-column v-for="i in HOUSE_COLUMNS" :key="i" :field="`cusp${i}`" :label="`${i}`" v-slot="props">
          <template v-for="cusp in cellCusps(props.row, i)" :key="cusp.number">
            <span v-if="props.row.cusps.length > HOUSE_COLUMNS" class="houses-table-sector" :class="`sector-${cusp.number}`">
              <DegreeValue :value="cusp.value" mode="dms" tooltip="sign" :prefix="`${cusp.number}/${props.row.cusps.length}`" :ayanamsha="applied ? ayanamshaLabel(applied) : null" />
            </span>
            <DegreeValue v-else :value="cusp.value" mode="dms" tooltip="sign" :prefix="`${cusp.number}/${props.row.cusps.length}`" :ayanamsha="applied ? ayanamshaLabel(applied) : null" />
          </template>
        </b-table-column>
      </b-table>
      <p v-if="fallbacks.length" class="result-summary houses-table-note">
        * Not defined at this latitude:
        <template v-for="(set, i) in fallbacks" :key="set.system">{{ i ? ', ' : '' }}{{ systemName(set.system) }} is shown as {{ systemName(set.fallback!) }}</template>
      </p>
    </template>
  </ResultPanel>
    </b-tab-item>
    <b-tab-item :label="TABS[2]!.label" :icon="TABS[2]!.icon">
      <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
        <template #summary>The ascendant and the other points of the moment and place. They are tropical, whatever zodiac the cusps are in.</template>
        <template #default="{ data: res }">
          <p class="title is-4 houses-ascendant"><span class="houses-ascendant-label">{{ LEXICON.angles.ascendant }}</span> <DegreeValue :value="(res as HousesResult).angles.ascendant" :ayanamsha="null" /></p>
          <PointsTable :points="(res as HousesResult).angles" :omit="['ascendant']" paired />
        </template>
      </ResultPanel>
    </b-tab-item>
  </b-tabs>
  </section>
</template>
