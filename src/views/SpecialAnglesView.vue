<script setup lang="ts">
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEndpoint } from '../api/useEndpoint'
import { momentParams, useMomentForm } from '../lib/queryForms'
import { usePreferencesStore } from '../stores/preferences'
import { useReferenceStore } from '../stores/reference'
import { ayanamshaLabel } from '../lib/zodiac'
import { formatPercent, round } from '../lib/format'
import MomentFields from '../components/MomentFields.vue'
import LocationFields from '../components/LocationFields.vue'
import BodyKey from '../components/BodyKey.vue'
import DegreeValue from '../components/DegreeValue.vue'
import RunButton from '../components/RunButton.vue'
import ResultPanel from '../components/ResultPanel.vue'
import UtcTime from '../components/UtcTime.vue'
import AyanamshaSelect from '../components/AyanamshaSelect.vue'
import { useAyanamshaKey } from '../lib/queryForms'
import type { AyanamshaValue, GeoJson, Moment } from '../api/types'

/**
 * Points derived from the ascendant, the bodies and the day, in two panes: the Indian
 * upagrahas, special lagnas and sphutas, and the Greek lots. Choosing a tab sends its query,
 * unless the answer to that very query is already kept: see `RunMode` in `useEndpoint`.
 */
const TABS = [
  { key: 'sphutas', label: 'Sphutas', icon: 'star-david' },
  { key: 'lots', label: 'Greek Lots', icon: 'clover-outline' },
] as const
type TabKey = (typeof TABS)[number]['key']

const route = useRoute()
const router = useRouter()
/** The tab in force is in the address (`?tab=lots`), so that each can be linked to. */
const activeTab = computed({
  get: () => Math.max(TABS.findIndex((t) => t.key === route.query.tab), 0),
  set: (index: number) => {
    router.replace({ query: { ...route.query, tab: index > 0 ? TABS[index]?.key : undefined } })
  },
})
const tab = computed<TabKey>(() => TABS[activeTab.value]!.key)

const prefs = usePreferencesStore()
const reference = useReferenceStore()
const moment = useMomentForm()

onMounted(() => reference.loadAll())

/** The API's own default here, used until another ayanamsha is chosen. */
const DEFAULT_AYANAMSHA = 'tc'

// The Sphutas pane keeps its own ayanamsha: its points are always sidereal, whatever zodiac
// the other pages are set to. The lots follow the zodiac chosen for the app.
const form = reactive({ aya: prefs.ayanamshas[0] ?? DEFAULT_AYANAMSHA })
const lotsAya = useAyanamshaKey()

/** A named sidereal longitude: a special lagna or a sphuta. */
interface SphutaPoint {
  key: string
  name: string
  lng: number
  /** Yogi and avayogi only: the nakshatra the point falls in, and its lord. */
  nakshatra?: { num: number; name: string; lord: string }
  lord?: string
}

/** An upagraha: the sidereal ascendant at a moment within its lord's eighth of the day or night. */
interface Upagraha {
  key: string
  name: string
  lord: string
  /** Which of the eight parts, 1 to 8. */
  part: number
  date: Moment
  lng: number
}

interface SphutasResult {
  date: Moment
  geo: GeoJson
  ps: string
  ayanamsha: AyanamshaValue
  day: {
    rise: Moment
    set: Moment
    next_rise: Moment
    kind: string
    is_day_time: boolean
    /** Sunday is 0, by the local date of the sunrise. */
    weekday: number
    /** Part of the sunrise-to-sunrise day elapsed, 0 to 1. */
    progress: number
    part_length: number
    /** Lords of the eight parts of the daylight or the night in force; one part has none. */
    part_lords: string[]
  }
  yoga: { num: number; sum: number; fraction: number }
  upagrahas: Upagraha[]
  lagnas: SphutaPoint[]
  sphutas: SphutaPoint[]
  santana_tithi: number
}

const { data, error, loading: sphutasLoading, run, lastUrl } = useEndpoint<SphutasResult>('/sphutas')

/** A Greek lot: a longitude cast from the ascendant by the arc between two bodies or lots. */
interface LotsResult {
  date: Moment
  geo: GeoJson
  ps: string
  sidereal: boolean
  ayanamsha: AyanamshaValue | null
  /** Whether the Sun is up: the lots of a night are cast the other way round. */
  is_day_time: boolean
  ascendant: number
  lots: { key: string; name: string; lng: number }[]
}

const lotsQuery = useEndpoint<LotsResult>('/greek-lots')
const loading = computed(() => (tab.value === 'sphutas' ? sphutasLoading.value : lotsQuery.loading.value))

/** The ayanamsha of the lots on screen, or null when they are tropical. */
const lotsZodiac = computed(() => (lotsQuery.data.value?.sidereal ? ayanamshaLabel(lotsQuery.data.value.ayanamsha?.name) : null))

/** Names each row by its lot: `lot-fortune`, `lot-sex_female`. */
function lotRowClass(row: { key: string }): string {
  return `lot-${row.key}`
}

/** The button that sends the query, so that choosing a tab can press it. */
const runButton = ref<InstanceType<typeof RunButton> | null>(null)
// Choosing a tab shows the kept answer, or asks where there is none.
watch(activeTab, () => runButton.value?.send('kept'), { flush: 'post' })

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Names each row by its point: `sphuta-gulika`, `sphuta-sri_lagna`, `sphuta-bhrgu_bindu`. */
function rowClass(row: { key: string }): string {
  return `sphuta-${row.key}`
}

function submit() {
  if (tab.value === 'sphutas') run({ ...momentParams(moment), aya: form.aya, loc: prefs.loc })
  else lotsQuery.run({ ...momentParams(moment), loc: prefs.loc, aya: lotsAya.value || undefined })
}
</script>

<template>
  <section class="view-page view-sphutas">
    <ControlPanel>
      <MomentFields :form="moment" />
      <b-field v-if="tab === 'sphutas'" grouped group-multiline>
        <b-field class="ayanamsha-select" label="Ayanamsha" label-position="on-border">
          <b-select v-model="form.aya" size="is-small">
            <option v-for="a in reference.ayanamshas" :key="a.key" :value="a.key">{{ ayanamshaLabel(a.name) }}</option>
          </b-select>
        </b-field>
      </b-field>
      <AyanamshaSelect v-else v-model="lotsAya" />
      <LocationFields />
      <RunButton ref="runButton" :loading="loading" @click="submit" />
    </ControlPanel>

    <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs special-angles-tabs">
      <b-tab-item :label="TABS[0].label" :icon="TABS[0].icon">
        <InfoNote>Upagrahas, special lagnas and sphutas of a moment and place: sidereal points derived from the ascendant, the grahas and the sunrise-to-sunrise day.</InfoNote>
        <ResultPanel :data="data" :error="error" :loading="sphutasLoading" :last-url="lastUrl">
          <template #summary="{ data: res }">
            {{ (res as SphutasResult).ps === 'topo' ? 'topocentric' : 'geocentric' }} ·
            sidereal ({{ ayanamshaLabel((res as SphutasResult).ayanamsha.name) }}, {{ round((res as SphutasResult).ayanamsha.value, 4) }}°)
          </template>
          <template #default="{ data: res }">
            <p class="sphutas-day mb-2">
              <strong>{{ WEEKDAYS[(res as SphutasResult).day.weekday] }}</strong>,
              {{ (res as SphutasResult).day.is_day_time ? 'daytime' : 'night-time' }} ·
              sunrise <UtcTime :value="(res as SphutasResult).day.rise" /> ·
              {{ formatPercent((res as SphutasResult).day.progress) }} of the day elapsed ·
              yoga {{ (res as SphutasResult).yoga.num }} ({{ formatPercent((res as SphutasResult).yoga.fraction) }} elapsed) ·
              santāna tithi {{ (res as SphutasResult).santana_tithi }}
            </p>
            <p class="sphutas-parts mb-3">
              Lords of the eight parts of the {{ (res as SphutasResult).day.is_day_time ? 'daylight' : 'night' }}:
              <template v-for="(lord, index) in (res as SphutasResult).day.part_lords" :key="index">
                <span v-if="index"> · </span>
                <BodyKey v-if="lord" :value="lord" />
                <span v-else class="is-lordless" title="This part has no lord">—</span>
              </template>
            </p>

            <div class="sphutas-tables">
              <b-table class="sphutas-table" :data="(res as SphutasResult).upagrahas" :row-class="rowClass" striped narrowed>
                <b-table-column field="name" label="Upagraha" v-slot="props"><span :title="props.row.key">{{ props.row.name }}</span></b-table-column>
                <b-table-column field="lord" label="Lord" v-slot="props"><BodyKey :value="props.row.lord" /></b-table-column>
                <b-table-column field="part" label="Part" numeric v-slot="props">{{ props.row.part }}</b-table-column>
                <b-table-column field="date" label="At" v-slot="props"><UtcTime :value="props.row.date" /></b-table-column>
                <b-table-column field="lng" label="Longitude" v-slot="props">
                  <DegreeValue :value="props.row.lng" :ayanamsha="ayanamshaLabel((res as SphutasResult).ayanamsha.name)" />
                </b-table-column>
              </b-table>

              <b-table class="sphutas-table" :data="(res as SphutasResult).lagnas" :row-class="rowClass" striped narrowed>
                <b-table-column field="name" label="Special lagna" v-slot="props"><span :title="props.row.key">{{ props.row.name }}</span></b-table-column>
                <b-table-column field="lng" label="Longitude" v-slot="props">
                  <DegreeValue :value="props.row.lng" :ayanamsha="ayanamshaLabel((res as SphutasResult).ayanamsha.name)" />
                </b-table-column>
              </b-table>

              <b-table class="sphutas-table" :data="(res as SphutasResult).sphutas" :row-class="rowClass" striped narrowed>
                <b-table-column field="name" label="Sphuta" v-slot="props"><span :title="props.row.key">{{ props.row.name }}</span></b-table-column>
                <b-table-column field="lng" label="Longitude" v-slot="props">
                  <DegreeValue :value="props.row.lng" :ayanamsha="ayanamshaLabel((res as SphutasResult).ayanamsha.name)" />
                </b-table-column>
                <b-table-column field="nakshatra" label="Nakshatra" v-slot="props">
                  <template v-if="props.row.nakshatra">{{ props.row.nakshatra.name }} · <BodyKey :value="props.row.nakshatra.lord" /></template>
                </b-table-column>
              </b-table>
            </div>
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item :label="TABS[1].label" :icon="TABS[1].icon">
        <InfoNote>The Greek lots of a moment and place: Fortune, Spirit and the lots built on them, each cast from the ascendant by the arc between two points, the other way round by night.</InfoNote>
        <ResultPanel :data="lotsQuery.data.value" :error="lotsQuery.error.value" :loading="lotsQuery.loading.value" :last-url="lotsQuery.lastUrl.value">
          <template #summary="{ data: res }">
            {{ (res as LotsResult).ps }} · {{ lotsZodiac ? `sidereal (${lotsZodiac}, ${round((res as LotsResult).ayanamsha?.value ?? 0, 4)}°)` : 'tropical' }} ·
            {{ (res as LotsResult).is_day_time ? 'daytime' : 'night-time' }} · ascendant
            <DegreeValue :value="(res as LotsResult).ascendant" :ayanamsha="lotsZodiac" />
          </template>
          <template #default="{ data: res }">
            <div class="sphutas-tables">
              <b-table class="sphutas-table lots-table" :data="(res as LotsResult).lots" :row-class="lotRowClass" striped narrowed>
                <b-table-column field="name" label="Lot" v-slot="props"><span :title="props.row.key">{{ props.row.name }}</span></b-table-column>
                <b-table-column field="lng" label="Longitude" v-slot="props">
                  <DegreeValue :value="props.row.lng" :ayanamsha="lotsZodiac" />
                </b-table-column>
              </b-table>
            </div>
          </template>
        </ResultPanel>
      </b-tab-item>
    </b-tabs>
  </section>
</template>
