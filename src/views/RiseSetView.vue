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
import { momentParams, useMomentForm, useSolarRef } from '../lib/queryForms'
import SolarRefSelect from '../components/SolarRefSelect.vue'
import SolarRefNote from '../components/SolarRefNote.vue'
import SolarTimeTable, { type SolarTimeResult } from '../components/SolarTimeTable.vue'
import MomentFields from '../components/MomentFields.vue'
import LocationFields from '../components/LocationFields.vue'
import BodySelect from '../components/BodySelect.vue'
import { initialBodies } from '../lib/bodySets'
import type { BodySetKey } from '../stores/preferences'
import UtcTime from '../components/UtcTime.vue'
import ResultPanel from '../components/ResultPanel.vue'
import TransitPaths, { type TransitEventsResult } from '../components/TransitPaths.vue'
import IndianDayTable, { type IndianDayResult } from '../components/IndianDayTable.vue'
import { usePreferencesStore } from '../stores/preferences'
import { round } from '../lib/format'
import type { DayTransitsForBody, GeoJson, RiseSetDay, RiseSetDaysForBody, RiseSetOptionsJson, SolarRefHead } from '../api/types'
import GlyphText from '../components/GlyphText.vue'

/**
 * Risings, settings and meridian transits in five panes: the bodies' paths over the place
 * played through two days, the events around a moment, those of each local day over a span,
 * the sunrise-to-sunrise day in Indian units of time, and the solar time of the place.
 * Choosing a tab sends its query, unless the answer to that very query is already kept: see
 * `RunMode` in `useEndpoint`.
 */
const TABS = [
  { key: 'paths', label: 'Sun and Moon Paths', icon: 'play-circle-outline' },
  { key: 'day', label: 'Rise / Set', icon: 'weather-sunset-up' },
  { key: 'days', label: 'By Day', icon: 'calendar-range' },
  { key: 'indian', label: 'Indian Day', icon: 'white-balance-sunny' },
  { key: 'solar', label: 'Solar Time', icon: 'sun-clock' },
] as const
type TabKey = (typeof TABS)[number]['key']

const route = useRoute()
const router = useRouter()
/** The tab in force is in the address (`?tab=days`), so that each can be linked to. */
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
const solarRef = useSolarRef()
/** The tables start with the classic seven, and offer no set with the lunar nodes. */
const RISE_SET_BODIES = ['su', 'mo', 'me', 've', 'ma', 'ju', 'sa']
const RISE_SET_SETS: BodySetKey[] = ['lights', 'classic', 'extended']
const form = reactive({
  bodies: initialBodies('rise_set', RISE_SET_BODIES),
  /** The day pane's disc alignment and refraction, as one number. */
  mode: 0,
  days: 8,
  pdays: 1,
  disc: '',
  refraction: '',
  twilight: '',
  hindu: false,
  /** How the paths are stepped between events. */
  interval: 'even',
})

interface RiseSetResult {
  date: unknown
  geo: GeoJson
  bodies: DayTransitsForBody[]
}
interface RiseSetsResult extends SolarRefHead {
  date: unknown
  geo: GeoJson
  days: number
  pdays: number
  options: RiseSetOptionsJson
  bodies: RiseSetDaysForBody[]
}

const dayQuery = useEndpoint<RiseSetResult>('/rise-set')
const daysQuery = useEndpoint<RiseSetsResult>('/rise-sets')
const pathsQuery = useEndpoint<TransitEventsResult>('/rise-set-events')
const indianQuery = useEndpoint<IndianDayResult>('/indian-day')
const solarQuery = useEndpoint<SolarTimeResult>('/solar-time')
const loading = computed(() => ({ paths: pathsQuery, day: dayQuery, days: daysQuery, indian: indianQuery, solar: solarQuery })[tab.value].loading.value)

/** The body on show in the By Day pane. */
const bodyTab = ref(0)
watch(daysQuery.data, (res) => {
  if (bodyTab.value >= (res?.bodies.length ?? 0)) bodyTab.value = 0
})

function bodyName(key: string): string {
  return reference.bodies.find((b) => b.key === key)?.name ?? key
}

/**
 * Why a day has neither a rise nor a set (polar regions): the body stays above or below the
 * horizon. Judged from the altitudes at the two meridian transits, which are always given.
 */
function dayNote(day: RiseSetDay): string {
  if (day.rise !== null || day.set !== null) return ''
  if (day.alt_min > 0) return 'up all day'
  if (day.alt_max < 0) return 'down all day'
  return ''
}

function optionsSummary(o: RiseSetOptionsJson): string {
  const parts = o.twilight
    ? [`${o.twilight} twilight`]
    : [`disc: ${o.disc}`, `refraction: ${o.refraction ? 'on' : 'off'}`, `horizon: ${round(o.horizon, 2)}°`]
  if (o.fixed) parts.push('fixed radius')
  if (o.dip) parts.push('dip')
  if (o.geocentric) parts.push('geocentric')
  if (o.ignore_latitude) parts.push('no latitude')
  return parts.join(' · ')
}

/** The button that sends the query, so that choosing a tab can press it. */
const runButton = ref<InstanceType<typeof RunButton> | null>(null)
// Choosing a tab shows the kept answer, or asks where there is none.
watch(activeTab, () => runButton.value?.send('kept'), { flush: 'post' })

/** The bodies of the Sun and Moon Paths pane: its drawing has room for these two alone. */
const PATH_BODIES = ['su', 'mo']

function submit() {
  if (tab.value === 'indian') {
    indianQuery.run({ ...momentParams(moment), loc: prefs.loc })
    return
  }
  if (tab.value === 'solar') {
    solarQuery.run({ ...momentParams(moment), loc: prefs.loc })
    return
  }
  const shared = { bodies: form.bodies, ...momentParams(moment), loc: prefs.loc }
  if (tab.value === 'day') {
    dayQuery.run({ ...shared, mode: form.mode })
    return
  }
  // The days, or the day the paths are drawn round, may start at a crossing of the meridian by the Sun.
  const options = { disc: form.disc, refraction: form.refraction, twilight: form.twilight, hindu: form.hindu ? 1 : undefined, ref: solarRef.key || undefined }
  if (tab.value === 'days') daysQuery.run({ ...shared, days: form.days, pdays: form.pdays, ...options })
  // The animation is of the Sun and the Moon only, whatever the other panes list.
  else pathsQuery.run({ ...shared, bodies: PATH_BODIES, ...options, interval: form.interval === 'even' ? undefined : form.interval })
}
</script>

<template>
  <section class="view-page view-rise-set">
    <ControlPanel>
      <BodySelect v-if="tab === 'day' || tab === 'days'" v-model="form.bodies" view="rise_set" :sets="RISE_SET_SETS" />
      <MomentFields :form="moment" />
      <LocationFields />
      <b-field v-if="tab === 'day'" label="Mode (disc alignment / refraction)" label-position="on-border">
        <b-numberinput size="is-small" v-model="form.mode" :min="0" :max="7" :controls="false" />
      </b-field>
      <template v-else-if="tab !== 'indian' && tab !== 'solar'">
        <b-field v-if="tab === 'days'" label="Days" grouped group-multiline>
          <b-field label="Before" label-position="on-border">
            <b-numberinput size="is-small" v-model="form.pdays" :min="0" :step="1" :controls="false" />
          </b-field>
          <b-field label="After" label-position="on-border">
            <b-numberinput size="is-small" v-model="form.days" :min="0" :step="1" :controls="false" />
          </b-field>
        </b-field>
        <b-field v-else label="Steps" label-position="on-border">
          <b-select size="is-small" v-model="form.interval">
            <option value="even">Even (120 a day)</option>
            <option value="ghati">Ghatis (60 from rise to rise)</option>
            <option value="muhurta">Muhurtas (15 by day, 15 by night)</option>
          </b-select>
        </b-field>
        <b-field label="Disc" label-position="on-border">
          <b-select size="is-small" v-model="form.disc" :disabled="form.hindu">
            <option value="">Default (centre)</option>
            <option value="upper">Upper limb</option>
            <option value="center">Centre</option>
            <option value="lower">Lower limb</option>
          </b-select>
        </b-field>
        <b-field label="Refraction" label-position="on-border">
          <b-select size="is-small" v-model="form.refraction" :disabled="form.hindu">
            <option value="">Default (on)</option>
            <option value="1">On</option>
            <option value="0">Off</option>
          </b-select>
        </b-field>
        <b-field label="Twilight" label-position="on-border">
          <b-select size="is-small" v-model="form.twilight">
            <option value="">None (horizon)</option>
            <option value="civil">Civil (−6°)</option>
            <option value="nautical">Nautical (−12°)</option>
            <option value="astronomical">Astronomical (−18°)</option>
          </b-select>
        </b-field>
        <b-field>
          <b-checkbox size="is-small" v-model="form.hindu">Hindu rising</b-checkbox>
        </b-field>
        <SolarRefSelect v-model="solarRef.key" :label="tab === 'days' ? 'Days start at' : 'Day starts at'" />
      </template>
      <RunButton ref="runButton" :loading="loading" @click="submit" />
    </ControlPanel>

    <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs rise-set-tabs">
      <b-tab-item :label="TABS[0].label" :icon="TABS[0].icon">
        <InfoNote>
          The bodies' paths over the place, from half a day before the local day of the moment to half a day after it.
          Drag the lanes at the foot to move through the span.
        </InfoNote>
        <ResultPanel :data="pathsQuery.data.value" :error="pathsQuery.error.value" :loading="pathsQuery.loading.value" :last-url="pathsQuery.lastUrl.value">
          <template #default="{ data: res }">
            <TransitPaths :result="res as TransitEventsResult" :active="tab === 'paths'" />
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item :label="TABS[1].label" :icon="TABS[1].icon">
        <InfoNote>The risings, settings and meridian transits around the moment.</InfoNote>
        <ResultPanel :data="dayQuery.data.value" :error="dayQuery.error.value" :loading="dayQuery.loading.value" :last-url="dayQuery.lastUrl.value">
          <template #default="{ data: res }">
            <b-table :data="(res as RiseSetResult).bodies" striped narrowed>
              <b-table-column field="key" label="Body" v-slot="props"><BodyKey :value="props.row.key" /></b-table-column>
              <b-table-column field="prev_set" label="Prev set" v-slot="props"><UtcTime :value="props.row.prev_set" /></b-table-column>
              <b-table-column field="rise" label="Rise" v-slot="props"><UtcTime :value="props.row.rise" /></b-table-column>
              <b-table-column field="mc" label="MC" v-slot="props"><UtcTime :value="props.row.mc" /></b-table-column>
              <b-table-column field="set" label="Set" v-slot="props"><UtcTime :value="props.row.set" /></b-table-column>
              <b-table-column field="ic" label="IC" v-slot="props"><UtcTime :value="props.row.ic" /></b-table-column>
              <b-table-column field="next_rise" label="Next rise" v-slot="props"><UtcTime :value="props.row.next_rise" /></b-table-column>
              <b-table-column field="min_alt" label="Min alt" v-slot="props">{{ round(props.row.min_alt) }}</b-table-column>
              <b-table-column field="max_alt" label="Max alt" v-slot="props">{{ round(props.row.max_alt) }}</b-table-column>
            </b-table>
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item :label="TABS[2].label" :icon="TABS[2].icon">
        <InfoNote>Rise, set and meridian transits for each local day, with the altitude range.</InfoNote>
        <ResultPanel :data="daysQuery.data.value" :error="daysQuery.error.value" :loading="daysQuery.loading.value" :last-url="daysQuery.lastUrl.value">
          <template #summary="{ data: res }">{{ optionsSummary((res as RiseSetsResult).options) }}<template v-if="(res as RiseSetsResult).ref"> · days <SolarRefNote :result="(res as RiseSetsResult)" /></template></template>
          <template #default="{ data: res }">
            <b-tabs v-model="bodyTab" size="is-small" :animated="false" class="rise-sets-tabs">
              <b-tab-item v-for="body in (res as RiseSetsResult).bodies" :key="body.key" :label="withBodySymbol(body.key, bodyName(body.key))"><template #header><span><GlyphText :text="withBodySymbol(body.key, bodyName(body.key))" /></span></template>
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
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item :label="TABS[3].label" :icon="TABS[3].icon">
        <InfoNote>The sunrise-to-sunrise day containing the date, with ghati/vighati time units.</InfoNote>
        <ResultPanel :data="indianQuery.data.value" :error="indianQuery.error.value" :loading="indianQuery.loading.value" :last-url="indianQuery.lastUrl.value">
          <template #default="{ data: res }">
            <IndianDayTable :result="res as IndianDayResult" />
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item :label="TABS[4].label" :icon="TABS[4].icon">
        <InfoNote>The time by the Sun at the place: solar noon, the equation of time, and the day's transits of the Sun and the Moon.</InfoNote>
        <ResultPanel :data="solarQuery.data.value" :error="solarQuery.error.value" :loading="solarQuery.loading.value" :last-url="solarQuery.lastUrl.value">
          <template #default="{ data: res }">
            <SolarTimeTable :result="res as SolarTimeResult" />
          </template>
        </ResultPanel>
      </b-tab-item>
    </b-tabs>
  </section>
</template>
