<script setup lang="ts">
import { computed } from 'vue'
import UtcTime from './UtcTime.vue'
import { useTimeBasis } from '../lib/timeBasis'
import { formatDuration, formatDurationWords, formatPercent, round } from '../lib/format'
import type { GeoJson, Moment } from '../api/types'

/**
 * The sunrise-to-sunrise day of `/indian-day` as a table: the moment in ghatis, vighatis and
 * liptas and in muhurtas, then the day's bounds and lengths.
 */
const basis = useTimeBasis()

export interface IndianDayResult {
  date: unknown
  geo: GeoJson
  rise: Moment
  set: Moment
  next_rise: Moment
  kind: string
  is_day_time: boolean
  day_length: number
  daylight_length: number
  night_length: number
  progress: number
  muhurta: number
  ghati: number
  vighati: number
  lipta: number
  half_day_muhurta: number
  weekday: number
  display: string
}

const props = defineProps<{ result: IndianDayResult }>()

/** The API's day kinds in plain words; an unknown kind shows as it came. */
const KIND_LABELS: Record<string, string> = {
  Normal: 'Ordinary day (the Sun rises and sets)',
  PolarDay: 'Midnight sun (no sunrise or sunset; bounded by lower meridian transits)',
  PolarNight: 'Polar night (no sunrise or sunset; bounded by upper meridian transits)',
}

/** One Indian time unit in the table: its name, value and the tooltip explaining it. */
interface UnitPart {
  name: string
  /** Names the unit in class names: `ghati` gives `.indian-day-ghati`. */
  slug: string
  /** The whole number, and any decimal places with their point (`.855`), shown smaller. */
  whole: string
  decimals: string
  hint: string
}

interface DayRow {
  key: string
  value: unknown
  duration: string
  hint: string
  parts: UnitPart[]
  /** What stands between the parts of a combined row. */
  separator?: string
  /** Day or night, shown as a symbol before the value. */
  phase?: 'day' | 'night'
}

const rows = computed<DayRow[]>(() => {
  const res = props.result
  const row = (key: string, value: unknown, duration: number | null = null, hint = '', parts: UnitPart[] = []): DayRow => ({
    key,
    value,
    duration: duration === null ? '' : formatDuration(duration),
    hint,
    parts,
  })
  const split = (value: number, places = 0) => {
    const [whole = '', decimals = ''] = (places ? round(value, places) : String(Math.round(value))).split('.')
    return { whole, decimals: decimals ? `.${decimals}` : '' }
  }
  // Each unit is a fixed share of this sunrise-to-sunrise day, so its length follows the day's.
  const unit = (name: string, also: string, value: number, perDay: number, places = 0): UnitPart => ({
    name,
    slug: name.toLowerCase(),
    ...split(value, places),
    hint: `${name}${also ? ` (also ${also})` : ''} · 1/${perDay.toLocaleString('en')} of the day · ${formatDurationWords(res.day_length / perDay, true)}`,
  })
  const muhurta = unit('Muhurta', '', res.muhurta, 30)
  // Where the Sun neither rises nor sets, the day runs between two of its meridian transits:
  // there is no sunrise or sunset to show, so the rows say what the bounds really are.
  // Names what the times beside these labels are, following the "Show times as" choice.
  const mode = basis.mode.value
  const zone = mode === 'jd' ? 'Julian Day' : mode === 'local' ? `local, ${basis.offsetLabel.value}` : 'UTC'
  const transit = res.kind === 'PolarDay' ? 'lower' : res.kind === 'PolarNight' ? 'upper' : ''
  const bounds = transit
    ? [
        row(`Day begins (Sun's ${transit} meridian transit, ${zone})`, res.rise),
        row('Sunrise / sunset', res.kind === 'PolarDay' ? 'None: the Sun stays above the horizon' : 'None: the Sun stays below the horizon'),
        row(`Day ends (next ${transit} meridian transit, ${zone})`, res.next_rise),
      ]
    : [row(`Sunrise (${zone})`, res.rise), row(`Sunset (${zone})`, res.set), row(`Next sunrise (${zone})`, res.next_rise)]
  return [
    {
      ...row('', '', null, '', [
        unit('Ghati', 'Danda', res.ghati, 60),
        unit('Vighati', 'Pala', res.vighati, 3600),
        unit('Lipta', 'Vipala', res.lipta, 216000, 3),
      ]),
      phase: res.is_day_time ? 'day' : 'night',
    },
    {
      ...row('', '', null, '', [
        muhurta,
        {
          name: 'Half-day muhurta',
          slug: 'half-day-muhurta',
          ...split(res.half_day_muhurta),
          hint: `Half-day muhurta · 1/15 of the ${res.is_day_time ? 'daylight' : 'night'} · ${formatDurationWords((res.is_day_time ? res.daylight_length : res.night_length) / 15, true)}`,
        },
      ]),
      separator: '/',
    },
    row('Progress', formatPercent(res.progress), res.progress * res.day_length),
    row('Kind', `${res.is_day_time ? 'Daytime' : 'Nighttime'} / ${KIND_LABELS[res.kind] ?? res.kind}`),
    ...bounds,
    row('Day length (days)', round(res.day_length, 5), res.day_length),
    row('Daylight length (days)', round(res.daylight_length, 5), res.daylight_length),
    row('Night length (days)', round(res.night_length, 5), res.night_length),
    row('Weekday', res.weekday),
  ]
})
</script>

<template>
  <b-table :data="rows" striped narrowed>
    <b-table-column field="key" label="Field" v-slot="cell">
      <span v-if="cell.row.parts.length" class="indian-day-units">
        <template v-for="(part, index) in cell.row.parts" :key="part.name">
          <span v-if="index" class="indian-day-separator">{{ cell.row.separator ?? ':' }}</span>
          <b-tooltip class="indian-day-unit" :label="part.hint" position="is-right">{{ part.name }}</b-tooltip>
        </template>
      </span>
      <b-tooltip v-else-if="cell.row.hint" class="indian-day-unit" :label="cell.row.hint" position="is-right">{{ cell.row.key }}</b-tooltip>
      <template v-else>{{ cell.row.key }}</template>
    </b-table-column>
    <b-table-column field="value" label="Value" v-slot="cell">
      <span v-if="cell.row.parts.length" class="indian-day-units">
        <b-tooltip v-if="cell.row.phase" class="indian-day-phase" :class="`is-${cell.row.phase}`" :label="cell.row.phase === 'day' ? 'Daytime' : 'Night-time'">{{ cell.row.phase === 'day' ? '☀︎' : '☾' }}</b-tooltip>
        <template v-for="(part, index) in cell.row.parts" :key="part.name">
          <span v-if="index" class="indian-day-separator">{{ cell.row.separator ?? ':' }}</span>
          <b-tooltip class="indian-day-unit-value" :label="part.hint">
            <span class="indian-day-unit-number" :class="`indian-day-${part.slug}`">
              <span :class="`indian-day-${part.slug}-whole`">{{ part.whole }}</span><span v-if="part.decimals" :class="`indian-day-${part.slug}-decimals`">{{ part.decimals }}</span>
            </span>
          </b-tooltip>
        </template>
      </span>
      <UtcTime v-else-if="typeof cell.row.value === 'object'" :value="cell.row.value" />
      <template v-else>{{ cell.row.value }}</template>
    </b-table-column>
    <b-table-column field="duration" label="Duration" numeric cell-class="indian-day-duration" v-slot="cell">{{ cell.row.duration }}</b-table-column>
  </b-table>
</template>
