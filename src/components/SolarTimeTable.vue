<script setup lang="ts">
import { computed } from 'vue'
import BodyKey from './BodyKey.vue'
import UtcTime from './UtcTime.vue'
import { round } from '../lib/format'
import type { DayTransitsForBody, GeoJson, Moment } from '../api/types'

/**
 * The answer of `/solar-time`: the time by the Sun at a place, then the risings, settings
 * and meridian transits of the Sun and the Moon in the local day of the moment.
 */
export interface SolarTimeResult {
  date: Moment
  geo: GeoJson
  /** The start of the local mean day the moment falls in. */
  day_start: Moment
  /** The Sun's upper crossing of the meridian in that day. */
  solar_noon: Moment
  /** Apparent less mean solar time, in minutes. */
  equation_of_time: number
  /** Hours from 0 to 24: 12 as the Sun crosses the meridian. */
  apparent_solar_time: number
  /** Hours from 0 to 24 by the longitude alone. */
  mean_solar_time: number
  is_day_time: boolean
  bodies: Omit<DayTransitsForBody, 'day_start'>[]
}

const props = defineProps<{ result: SolarTimeResult }>()

/** Hours as a clock time: 12.0489 is 12:02:56. */
function clock(hours: number): string {
  const total = Math.round((((hours % 24) + 24) % 24) * 3600) % 86400
  const part = (n: number) => String(n).padStart(2, '0')
  return `${part(Math.floor(total / 3600))}:${part(Math.floor((total % 3600) / 60))}:${part(total % 60)}`
}

/** Minutes with their sign, as minutes and seconds: 3.416 is +3 min 25 s. */
function signedMinutes(minutes: number): string {
  const seconds = Math.round(Math.abs(minutes) * 60)
  return `${minutes < 0 ? '−' : '+'}${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

interface SolarRow {
  key: string
  label: string
  hint: string
  moment?: Moment
  text?: string
}

const rows = computed<SolarRow[]>(() => {
  const res = props.result
  return [
    { key: 'apparent', label: 'Apparent solar time', hint: 'The time a sundial shows: 12:00:00 as the Sun crosses the meridian', text: clock(res.apparent_solar_time) },
    { key: 'mean', label: 'Mean solar time', hint: 'The time by the longitude of the place alone: UTC and four minutes for each degree east', text: clock(res.mean_solar_time) },
    { key: 'equation', label: 'Equation of time', hint: 'Apparent less mean solar time: how far the sundial is ahead of the clock', text: signedMinutes(res.equation_of_time) },
    { key: 'noon', label: 'Solar noon', hint: "The Sun's upper crossing of the meridian, whether or not it is above the horizon", moment: res.solar_noon },
    { key: 'start', label: 'Start of the day', hint: 'Midnight by mean solar time, where the local day of the moment begins', moment: res.day_start },
    { key: 'light', label: 'Sun', hint: 'Whether the Sun is above the horizon at the moment', text: res.is_day_time ? 'Above the horizon' : 'Below the horizon' },
  ]
})
</script>

<template>
  <div class="solar-time">
    <b-table :data="rows" striped narrowed class="solar-time-table">
      <b-table-column field="label" label="Solar time" v-slot="props"><b-tooltip :label="props.row.hint" position="is-right" dashed multilined>{{ props.row.label }}</b-tooltip></b-table-column>
      <b-table-column label="Value" v-slot="props">
        <UtcTime v-if="props.row.moment" :value="props.row.moment" />
        <span v-else class="solar-time-value" :class="`is-${props.row.key}`">{{ props.row.text }}</span>
      </b-table-column>
    </b-table>
    <b-table :data="result.bodies" striped narrowed class="jd-table solar-time-transits">
      <b-table-column field="key" label="Body" v-slot="props"><BodyKey :value="props.row.key" /></b-table-column>
      <b-table-column field="prev_set" label="Prev set" v-slot="props"><UtcTime :value="props.row.prev_set" /></b-table-column>
      <b-table-column field="rise" label="Rise" v-slot="props"><UtcTime :value="props.row.rise" /></b-table-column>
      <b-table-column field="mc" label="MC" v-slot="props"><UtcTime :value="props.row.mc" /></b-table-column>
      <b-table-column field="set" label="Set" v-slot="props"><UtcTime :value="props.row.set" /></b-table-column>
      <b-table-column field="ic" label="IC" v-slot="props"><UtcTime :value="props.row.ic" /></b-table-column>
      <b-table-column field="next_rise" label="Next rise" v-slot="props"><UtcTime :value="props.row.next_rise" /></b-table-column>
      <b-table-column field="min_alt" label="Min alt" numeric v-slot="props">{{ round(props.row.min_alt, 3) }}°</b-table-column>
      <b-table-column field="max_alt" label="Max alt" numeric v-slot="props">{{ round(props.row.max_alt, 3) }}°</b-table-column>
    </b-table>
  </div>
</template>
