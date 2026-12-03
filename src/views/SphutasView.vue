<script setup lang="ts">
import { onMounted, reactive } from 'vue'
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
import type { AyanamshaValue, GeoJson, Moment } from '../api/types'

const prefs = usePreferencesStore()
const reference = useReferenceStore()
const moment = useMomentForm()

onMounted(() => reference.loadAll())

/** The API's own default here, used until another ayanamsha is chosen. */
const DEFAULT_AYANAMSHA = 'tc'

// The page keeps its own ayanamsha: these points are always sidereal, whatever zodiac the
// other pages are set to.
const form = reactive({ aya: prefs.ayanamshas[0] ?? DEFAULT_AYANAMSHA })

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

const { data, error, loading, run, lastUrl } = useEndpoint<SphutasResult>('/sphutas')

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Names each row by its point: `sphuta-gulika`, `sphuta-sri_lagna`, `sphuta-bhrgu_bindu`. */
function rowClass(row: { key: string }): string {
  return `sphuta-${row.key}`
}

function submit() {
  run({ ...momentParams(moment), aya: form.aya, loc: prefs.loc })
}
</script>

<template>
  <section class="view-page view-sphutas">
    <p class="view-subtitle subtitle">Upagrahas, special lagnas and sphutas of a moment and place: sidereal points derived from the ascendant, the grahas and the sunrise-to-sunrise day.</p>

    <div class="view-form box horizontal-form">
      <MomentFields :form="moment" />
      <b-field grouped group-multiline>
        <b-field class="ayanamsha-select" label="Ayanamsha" label-position="on-border">
          <b-select v-model="form.aya" size="is-small">
            <option v-for="a in reference.ayanamshas" :key="a.key" :value="a.key">{{ ayanamshaLabel(a.name) }}</option>
          </b-select>
        </b-field>
      </b-field>
      <LocationFields />
      <RunButton :loading="loading" @click="submit" />
    </div>

    <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
      <template #default="{ data: res }">
        <p class="result-summary">
          {{ (res as SphutasResult).ps === 'topo' ? 'topocentric' : 'geocentric' }} ·
          sidereal ({{ ayanamshaLabel((res as SphutasResult).ayanamsha.name) }}, {{ round((res as SphutasResult).ayanamsha.value, 4) }}°)
        </p>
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
  </section>
</template>
