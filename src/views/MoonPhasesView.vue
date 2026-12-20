<script setup lang="ts">
import { karanaName, pakshaName, tithiDayName } from '../lib/lexicon'
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import RunButton from '../components/RunButton.vue'
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEndpoint } from '../api/useEndpoint'
import { momentParams, rangeEndParams, scaleParams, useMomentForm, useRangeEndForm } from '../lib/queryForms'
import { currentJulianDay, dateTimeStringToJul } from '../lib/julian-date'
import MomentFields from '../components/MomentFields.vue'
import RangeEndFields from '../components/RangeEndFields.vue'
import LocationFields from '../components/LocationFields.vue'
import UtcTime from '../components/UtcTime.vue'
import DegreeValue from '../components/DegreeValue.vue'
import ResultPanel from '../components/ResultPanel.vue'
import MoonCycle from '../components/MoonCycle.vue'
import { usePreferencesStore } from '../stores/preferences'
import { round } from '../lib/format'
import { MOON_PHASES, phaseNumber } from '../lib/moonPhases'
import type { GeoJson, KaranaEntry, KaranaInfo, Moment, MoonPhaseEntry, TithiEntry, TithiInfo } from '../api/types'

/**
 * The Moon's month in four panes: an animation of the cycle (the first, shown by default), its
 * principal phases, the thirty tithis and the sixty karanas (half tithis, on whose boundaries
 * all four phases fall).
 * Choosing a tab sends its query, unless the answer to that very query is already kept: see
 * `RunMode` in `useEndpoint`.
 */
const TABS = [
  { key: 'cycle', label: 'Moon Cycle', icon: 'play-circle-outline' },
  { key: 'phases', label: 'Moon Phases', icon: 'moon-waning-crescent' },
  { key: 'tithis', label: 'Tithis', icon: 'moon-waxing-gibbous' },
  { key: 'karanas', label: 'Karanas', icon: 'circle-half-full' },
] as const
type TabKey = (typeof TABS)[number]['key']

const route = useRoute()
const router = useRouter()
/** The tab in force is in the address (`?tab=tithis`), so that each can be linked to. */
const activeTab = computed({
  get: () => Math.max(TABS.findIndex((t) => t.key === route.query.tab), 0),
  set: (index: number) => {
    router.replace({ query: { ...route.query, tab: index > 0 ? TABS[index]?.key : undefined } })
  },
})
const tab = computed<TabKey>(() => TABS[activeTab.value]!.key)

const moment = useMomentForm()
const rangeEnd = useRangeEndForm()
const prefs = usePreferencesStore()
/** How many each listing gives when it is open-ended, and the perspective of the phases. */
const opts = reactive({ phases: 52, tithis: 30, karanas: 60, ps: 'topo' as 'geo' | 'topo' })
/** The count box of the listing on show. */
const count = computed({
  get: () => (tab.value === 'cycle' ? 0 : opts[tab.value]),
  set: (value: number) => {
    if (tab.value !== 'cycle') opts[tab.value] = value
  },
})

/** The page's moment as a Julian Day. */
function momentJd(): number {
  const jd = moment.mode === 'jd' ? moment.jd : moment.mode === 'dt' ? dateTimeStringToJul(moment.dt) : null
  // "Now" is taken to the minute, so that the same query is not sent twice within one.
  return jd !== null && Number.isFinite(jd) ? jd : Math.floor(currentJulianDay() * 1440) / 1440
}
const jd6 = (jd: number) => Number(jd.toFixed(6))

// ---- Moon phases ----

interface MoonPhasesResult {
  date: unknown
  ps: string
  elongation: number
  elongation_speed: number
  waxing: boolean
  phases: MoonPhaseEntry[]
}

/**
 * The listing starts at the latest phase, so it is asked for from this many days before the
 * moment: more than the longest gap between two phases (about 8.3 days).
 */
const LOOKBACK_DAYS = 9
/** Phases the look-back can add ahead of the latest one. */
const LOOKBACK_PHASES = 2

const phasesQuery = useEndpoint<MoonPhasesResult>('/moon-phases')
/** The Moon at the moment itself: the listing's own summary is for its earlier start. */
const { data: atMoment, run: runAtMoment } = useEndpoint<MoonPhasesResult>('/moon-phases')

/** The moment and count of the listing shown; the count is null when it runs to an end date. */
const listedPhases = ref<{ jd: number; num: number | null } | null>(null)

/** A response's phases, each numbered 1 to 4 whichever version of the API gave them. */
function numbered(list: MoonPhaseEntry[] | undefined): MoonPhaseEntry[] {
  return (list ?? []).map((phase) => ({ ...phase, phase: phaseNumber(phase.phase, phase.num) ?? 0 }))
}

/** The phases from the latest one at the moment onwards. */
const phases = computed<MoonPhaseEntry[]>(() => {
  const all = numbered(phasesQuery.data.value?.phases)
  const shown = listedPhases.value
  if (!shown) return all
  const latest = all.reduce((found, phase, i) => (phase.jd <= shown.jd ? i : found), 0)
  return all.slice(latest, shown.num === null ? undefined : latest + shown.num)
})

/** Whether the API gave the Moon's longitude at each phase: older versions do not. */
const phasesHaveLongitudes = computed(() => phases.value.some((phase) => typeof phase.lng === 'number'))

/** Names the row by its phase (`phase-1` new moon to `phase-4` last quarter) and marks the latest one, already past. */
function phaseRowClass(row: MoonPhaseEntry): string {
  return `phase-${row.phase}${listedPhases.value && row.jd <= listedPhases.value.jd ? ' is-latest' : ''}`
}

// ---- Tithis and karanas ----

interface TithisResult {
  date: Moment
  ps: string
  elongation: number
  elongation_speed: number
  /** The tithi and the karana in force at the date. */
  tithi: TithiInfo
  karana: KaranaInfo
  /** One of the two lists: karanas when they were asked for. */
  tithis?: TithiEntry[]
  karanas?: KaranaEntry[]
  /** The phases that fall within an item of the list, at no boundary: the quarters among tithis. Absent from older versions of the API. */
  phases?: MoonPhaseEntry[]
}

/**
 * A table row: a tithi or a karana, with the moment the next one begins, the number of the
 * phase it begins at and the phase that falls within it, if any.
 */
type Row = (TithiEntry | KaranaEntry) & { end: Moment | null; hours: number | null; current: boolean; begins: number | null; within: MoonPhaseEntry | null }

const tithisQuery = useEndpoint<TithisResult>('/tithis')

/** The count of the listing shown; null when it runs to an end date. */
const listedTithis = ref<{ num: number | null } | null>(null)

/** Whether the result on screen lists karanas. */
const showsKaranas = computed(() => Array.isArray(tithisQuery.data.value?.karanas))

/**
 * The rows, each ending when the next begins. An open-ended request asks for one more than
 * the count, so the last row shown has its end too.
 */
const rows = computed<Row[]>(() => {
  const res = tithisQuery.data.value
  const all: (TithiEntry | KaranaEntry)[] = res?.karanas ?? res?.tithis ?? []
  const at = res?.date.jd ?? 0
  const between = numbered(res?.phases)
  return all.slice(0, listedTithis.value?.num ?? all.length).map((item, i) => {
    const next = all[i + 1] ?? null
    const within = between.find((phase) => phase.jd > item.jd && (!next || phase.jd < next.jd)) ?? null
    return { ...item, end: next, hours: next ? (next.jd - item.jd) * 24 : null, current: i === 0 && item.jd <= at, begins: (item.phase_offset ?? 0) > 0 ? null : phaseNumber(item.phase), within }
  })
})

/** Whether the API gave the Moon's longitude as each begins: older versions do not. */
const rowsHaveLongitudes = computed(() => rows.value.some((row) => typeof row.lng === 'number'))

function paksha(num: number): 'shukla' | 'krishna' {
  return num <= 15 ? 'shukla' : 'krishna'
}

/** The tithi a row belongs to: its own number, or a karana's tithi. */
function tithiNum(row: Row): number {
  return 'tithi' in row ? row.tithi : row.num
}

/**
 * Names the row by its paksha (`paksha-shukla`, `paksha-krishna`), by the phase it begins at
 * (`phase-1` new moon to `phase-4` last quarter) and marks the one in force (`is-current`).
 */
function rowClass(row: Row): string {
  const phase = row.begins ? ` phase-${row.begins}` : ''
  return `paksha-${paksha(tithiNum(row))}${phase}${row.current ? ' is-current' : ''}`
}

/** A karana's name, by its key; an older API's own name where it gives no key. */
function karanaLabel(k: { key?: string; name?: string }): string {
  return karanaName(k.key ?? k.name ?? '')
}

/** A tithi's full name, such as "Shukla Dwadashi"; Purnima and Amavasya stand alone. */
function tithiName(t: TithiInfo): string {
  return t.day === 15 ? tithiDayName(t.num) : `${pakshaName(t.paksha)} ${tithiDayName(t.num)}`
}

// ---- The cycle ----

/** Days the animation covers, from the moment. */
const CYCLE_DAYS = 60
/** Samples a day of the Moon's place in the sky, which turns through 15° an hour, and of its longitude. */
const SKY_PER_DAY = 24
const ZODIAC_PER_DAY = 6

/** A `/timeline` answer: each body's positions at even steps. */
interface TimelineResult<T> {
  geo?: GeoJson
  ps?: string
  bodies: { key: string; items: (T & { jd: number })[] }[]
}
const skyQuery = useEndpoint<TimelineResult<{ azi: number; alt: number }>>('/timeline')
const zodiacQuery = useEndpoint<TimelineResult<{ lng: number; lat: number }>>('/timeline')
const cyclePhasesQuery = useEndpoint<MoonPhasesResult>('/moon-phases')
const cycleTithisQuery = useEndpoint<TithisResult>('/tithis')
const cycleParts = [skyQuery, zodiacQuery, cyclePhasesQuery, cycleTithisQuery]

/** The animation's four answers together: there is nothing to show until all have come. */
const cycle = computed(() => {
  const [hor, ecl, phaseList, tithiList] = [skyQuery.data.value, zodiacQuery.data.value, cyclePhasesQuery.data.value, cycleTithisQuery.data.value]
  if (!hor || !ecl || !phaseList || !tithiList) return null
  return { ps: hor.ps, hor, ecl, phases: numbered(phaseList.phases), tithis: tithiList.tithis ?? [] }
})
const cycleLoading = computed(() => cycleParts.some((part) => part.loading.value))
const cycleError = computed(() => cycleParts.map((part) => part.error.value).find((e) => e) ?? null)

// ---- Sending ----

const loading = computed(() => (tab.value === 'phases' ? phasesQuery.loading.value : tab.value === 'cycle' ? cycleLoading.value : tithisQuery.loading.value))

/** The button that sends the query, so that choosing a tab can press it. */
const runButton = ref<InstanceType<typeof RunButton> | null>(null)
// Choosing a tab shows the kept answer, or asks where there is none.
watch(activeTab, () => runButton.value?.send('kept'), { flush: 'post' })

function submitPhases() {
  const at = momentJd()
  const end = rangeEndParams(rangeEnd)
  const openEnded = Object.keys(end).length === 0
  // A span in days is counted from the start, which is now earlier.
  if (typeof end.days === 'number') end.days += LOOKBACK_DAYS
  // The Julian Days sent are worked out from the moment, so they are in its time scale.
  const place = { ps: opts.ps, loc: opts.ps === 'topo' ? prefs.loc : undefined, ...scaleParams(moment) }
  listedPhases.value = { jd: at, num: openEnded ? opts.phases : null }
  phasesQuery.run({ jd: jd6(at - LOOKBACK_DAYS), ...end, num: opts.phases + LOOKBACK_PHASES, ...place })
  runAtMoment({ jd: jd6(at), num: 1, ...place })
}

function submitTithis(karanas: boolean) {
  const end = rangeEndParams(rangeEnd)
  const openEnded = Object.keys(end).length === 0
  const num = karanas ? opts.karanas : opts.tithis
  listedTithis.value = { num: openEnded ? num : null }
  tithisQuery.run({ ...momentParams(moment), ...end, num: openEnded ? num + 1 : undefined, karanas: karanas ? 1 : undefined })
}

function submitCycle() {
  // From the start of the hour, so that the same answers serve until the next one.
  const span = { jd: jd6(Math.floor(momentJd() * 24) / 24), days: CYCLE_DAYS, ...scaleParams(moment) }
  const pair = { ...span, bodies: 'su,mo', loc: prefs.loc }
  skyQuery.run({ ...pair, cs: 'hor', ps: 'topo', pd: SKY_PER_DAY })
  zodiacQuery.run({ ...pair, cs: 'ecl', ps: 'geo', pd: ZODIAC_PER_DAY })
  cyclePhasesQuery.run({ ...span, ps: 'geo' })
  cycleTithisQuery.run(span)
}

function submit() {
  if (tab.value === 'phases') submitPhases()
  else if (tab.value === 'cycle') submitCycle()
  else submitTithis(tab.value === 'karanas')
}
</script>

<template>
  <section class="view-page view-moon-phases">
    <ControlPanel>
      <MomentFields :form="moment" />
      <RangeEndFields v-if="tab !== 'cycle'" :form="rangeEnd" />
      <b-field v-if="tab !== 'cycle'" grouped group-multiline>
        <b-field label="Count (when open-ended)" label-position="on-border">
          <b-numberinput size="is-small" v-model="count" :min="1" :max="1000" :controls="false" />
        </b-field>
        <b-field v-if="tab === 'phases'" label="Perspective" label-position="on-border">
          <b-select size="is-small" v-model="opts.ps">
            <option value="topo">Topocentric</option>
            <option value="geo">Geocentric</option>
          </b-select>
        </b-field>
      </b-field>
      <LocationFields v-if="tab === 'cycle' || (tab === 'phases' && opts.ps === 'topo')" />
      <RunButton ref="runButton" :loading="loading" @click="submit" />
    </ControlPanel>

    <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs moon-tabs">
      <b-tab-item :label="TABS[0].label" :icon="TABS[0].icon">
        <InfoNote>
          {{ CYCLE_DAYS }} days of the Moon from the moment: its lit face, its place in the zodiac against the Sun's, and both in the sky of the place chosen.
          Drag the line at the foot to move through the span.
        </InfoNote>
        <ResultPanel :data="cycle" :error="cycleError" :loading="cycleLoading" :last-url="skyQuery.lastUrl.value">
          <template #default>
            <MoonCycle v-if="cycle" :hor="cycle.hor" :ecl="cycle.ecl" :phases="cycle.phases" :tithis="cycle.tithis" :active="tab === 'cycle'" />
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item :label="TABS[1].label" :icon="TABS[1].icon">
        <ResultPanel :data="phasesQuery.data.value" :error="phasesQuery.error.value" :loading="phasesQuery.loading.value" :last-url="phasesQuery.lastUrl.value">
          <template #default>
            <p v-if="atMoment" class="mb-2">
              Elongation {{ round(atMoment.elongation, 2) }}° ({{ atMoment.waxing ? 'waxing' : 'waning' }}),
              speed {{ round(atMoment.elongation_speed, 4) }}°/day
            </p>
            <b-table :data="phases" :row-class="phaseRowClass" striped narrowed>
              <b-table-column field="phase" label="Phase" v-slot="props">
                <span class="moon-phase" :class="`is-${props.row.phase}`">
                  <span class="moon-phase-icon">{{ MOON_PHASES[props.row.phase]?.icon }}</span>
                  {{ MOON_PHASES[props.row.phase]?.label ?? props.row.phase }}
                </span>
              </b-table-column>
              <b-table-column field="phase" label="#" v-slot="props">{{ props.row.phase }}</b-table-column>
              <b-table-column field="jd" label="When" v-slot="props"><UtcTime :value="props.row.jd" /></b-table-column>
              <b-table-column field="lng" label="Moon's longitude" :visible="phasesHaveLongitudes" v-slot="props"><DegreeValue :value="props.row.lng" /></b-table-column>
            </b-table>
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item v-for="pane in [TABS[2], TABS[3]]" :key="pane.key" :label="pane.label" :icon="pane.icon">
        <InfoNote>
          <template v-if="pane.key === 'tithis'">The lunar days of the Indian calendar: thirty 12° steps of the Moon's elongation from the Sun.</template>
          <template v-else>The sixty half tithis, 6° steps of the Moon's elongation from the Sun: all four Moon phases fall on their boundaries.</template>
          Times are geocentric, the same everywhere on Earth.
        </InfoNote>
        <ResultPanel
          v-if="tab === pane.key"
          :data="showsKaranas === (pane.key === 'karanas') ? tithisQuery.data.value : null"
          :error="tithisQuery.error.value"
          :loading="tithisQuery.loading.value"
          :last-url="tithisQuery.lastUrl.value"
        >
          <template #default="{ data: res }">
            <p class="tithi-now mb-2">
              <strong>{{ tithiName((res as TithisResult).tithi) }}</strong> (tithi {{ (res as TithisResult).tithi.num }}),
              karana {{ karanaLabel((res as TithisResult).karana) }} ·
              elongation {{ round((res as TithisResult).elongation, 2) }}°, speed {{ round((res as TithisResult).elongation_speed, 4) }}°/day
            </p>
            <b-table class="tithis-table" :data="rows" :row-class="rowClass" striped narrowed>
              <b-table-column field="num" label="#" numeric v-slot="props">{{ props.row.num }}</b-table-column>
              <b-table-column field="name" :label="showsKaranas ? 'Karana' : 'Tithi'" v-slot="props">
                <span class="tithi-name">{{ showsKaranas ? karanaLabel(props.row) : tithiDayName(props.row.num) }}</span>
              </b-table-column>
              <b-table-column field="tithi" label="Tithi" numeric :visible="showsKaranas" v-slot="props">{{ props.row.tithi }}</b-table-column>
              <b-table-column field="half" label="Half" numeric :visible="showsKaranas" v-slot="props">{{ props.row.half }}</b-table-column>
              <b-table-column field="paksha" label="Paksha" v-slot="props">
                <span class="tithi-paksha">{{ paksha(tithiNum(props.row)) === 'shukla' ? 'Shukla' : 'Krishna' }}</span>
              </b-table-column>
              <b-table-column field="jd" label="Begins" v-slot="props"><UtcTime :value="props.row" /></b-table-column>
              <b-table-column field="lng" label="Moon's longitude" :visible="rowsHaveLongitudes" v-slot="props">
                <span title="The Moon's ecliptic longitude as it begins"><DegreeValue :value="props.row.lng" /></span>
              </b-table-column>
              <b-table-column field="end" label="Ends" v-slot="props"><UtcTime v-if="props.row.end" :value="props.row.end" /></b-table-column>
              <b-table-column field="hours" label="Hours" numeric v-slot="props">{{ props.row.hours === null ? '' : round(props.row.hours, 2) }}</b-table-column>
              <b-table-column field="phase" label="Moon phase" v-slot="props">
                <span v-if="props.row.begins" class="moon-phase" :class="`is-${props.row.begins}`" title="It begins at this phase">
                  <span class="moon-phase-icon">{{ MOON_PHASES[props.row.begins]?.icon }}</span>
                  {{ MOON_PHASES[props.row.begins]?.label ?? props.row.begins }}
                </span>
                <span v-else-if="props.row.within" class="moon-phase is-within" :class="`is-${props.row.within.phase}`" title="This phase falls within it, at the time shown">
                  <span class="moon-phase-icon">{{ MOON_PHASES[props.row.within.phase]?.icon }}</span>
                  {{ MOON_PHASES[props.row.within.phase]?.label ?? props.row.within.phase }} <UtcTime :value="props.row.within.jd" />
                </span>
              </b-table-column>
            </b-table>
          </template>
        </ResultPanel>
      </b-tab-item>
    </b-tabs>
  </section>
</template>
