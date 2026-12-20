<script setup lang="ts">
import { stationTypeName } from '../lib/lexicon'
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import { usePerPage } from '../lib/paging'
import RowsPerPage from '../components/RowsPerPage.vue'
import { withBodySymbol } from '../lib/bodies'
import RunButton from '../components/RunButton.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEndpoint } from '../api/useEndpoint'
import { scaleParams, useMomentForm } from '../lib/queryForms'
import { currentJulianDay, dateTimeStringToJul, julToIsoDateTime } from '../lib/julian-date'
import { useReferenceStore } from '../stores/reference'
import MomentFields from '../components/MomentFields.vue'
import BodySelect from '../components/BodySelect.vue'
import { initialBodies } from '../lib/bodySets'
import UtcTime from '../components/UtcTime.vue'
import ResultPanel from '../components/ResultPanel.vue'
import { formatDaysHoursMinutes, round } from '../lib/format'
import { useDateFormat } from '../lib/dateFormat'
import type { Moment, MotionEvent, MotionSample, StationsForBody } from '../api/types'
import GlyphText from '../components/GlyphText.vue'
import RetrogradeLoop from '../components/RetrogradeLoop.vue'
import { useFullscreen } from '../lib/fullscreen'

const OUTER_PLANETS = ['me', 've', 'ma', 'ju', 'sa', 'ur', 'ne', 'pl']
const YEAR_DAYS = 365.25
/** The listing starts this many days early for each year ahead, unless a number is typed. */
const DAYS_BEFORE_PER_YEAR = 30
/** The fewest days before, however short the time ahead. */
const MIN_DAYS_BEFORE = 2
/** Where a listing by start date or Julian Day begins until a start is typed. */
const START_DAYS_BEFORE = 60


/**
 * The page's panes. Three draw one retrograde of one body, from the same answer and with the
 * same controls: its path across the sky (the first, shown by default), its phases along a
 * line of time, and the Earth and the body round the Sun. The last lists each body's
 * stations. The pane in force is in the address (`?tab=stations`).
 */
const TABS = [
  { key: 'loop', label: 'Retrograde Loop', icon: 'play-circle-outline' },
  { key: 'phases', label: 'Phases', icon: 'chart-bell-curve' },
  { key: 'orbits', label: 'Orbits', icon: 'orbit' },
  { key: 'stations', label: 'Table', icon: 'format-list-bulleted' },
] as const
const route = useRoute()
const router = useRouter()
const activePane = computed({
  get: () => Math.max(TABS.findIndex((t) => t.key === route.query.tab), 0),
  set: (index: number) => {
    router.replace({ query: { ...route.query, tab: index > 0 ? TABS[index]?.key : undefined } })
  },
})
const pane = computed(() => TABS[activePane.value]!.key)
/** Whether the pane is one of the drawings of a retrograde. */
const drawn = computed(() => pane.value !== 'stations')
/** The drawings can take the whole screen: the block that holds them does, so that it lasts from one retrograde to the next. */
const drawing = ref<HTMLElement | null>(null)
const fullscreen = useFullscreen(drawing)

const reference = useReferenceStore()
onMounted(() => reference.loadAll())
const moment = useMomentForm()
/** The Sun and the Moon are never retrograde: the sets are offered without them. */
const NO_STATIONS = ['su', 'mo']
const bodies = reactive({ keys: initialBodies('stations', OUTER_PLANETS, { exclude: NO_STATIONS }) })

/**
 * How the listing's range is given. Years or days ahead of the moment, starting some days
 * before it; or from a start date or Julian Day up to the moment.
 */
const listing = reactive({
  mode: 'years' as 'years' | 'days' | 'dt' | 'jd',
  years: 2,
  days: 90,
  /** Days before the moment typed by hand; null follows the rule. */
  before: null as number | null,
  /** A start typed by hand; empty or null is 60 days before the moment. */
  startDt: '',
  startJd: null as number | null,
})

/** The page's moment as a Julian Day. */
function momentJd(): number {
  const jd = moment.mode === 'jd' ? moment.jd : moment.mode === 'dt' ? dateTimeStringToJul(moment.dt) : null
  // "Now" is taken to the minute, so that the same query is not sent twice within one.
  return jd !== null && Number.isFinite(jd) ? jd : Math.floor(currentJulianDay() * 1440) / 1440
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Days ahead of the moment, in the years and days modes. */
const daysAhead = computed(() => {
  const amount = listing.mode === 'years' ? listing.years * YEAR_DAYS : listing.days
  return isNumber(amount) && amount > 0 ? amount : 0
})

/** 30 days for each year ahead, in proportion for part of a year, and never under 2 days. */
const defaultBefore = computed(() => Math.max(MIN_DAYS_BEFORE, (daysAhead.value / YEAR_DAYS) * DAYS_BEFORE_PER_YEAR))

const daysBefore = computed<number | null>({
  get: () => (isNumber(listing.before) ? listing.before : Number(defaultBefore.value.toFixed(2))),
  // A cleared box returns to the rule.
  set: (value) => {
    listing.before = isNumber(value) && value >= 0 ? value : null
  },
})

/** The start boxes show 60 days before the moment until another start is typed. */
const startDt = computed<string>({
  get: () => listing.startDt || julToIsoDateTime(momentJd() - START_DAYS_BEFORE),
  set: (value) => {
    listing.startDt = value
  },
})
const startJd = computed<number | null>({
  get: () => (isNumber(listing.startJd) ? listing.startJd : Number((momentJd() - START_DAYS_BEFORE).toFixed(5))),
  set: (value) => {
    listing.startJd = isNumber(value) ? value : null
  },
})

interface StationsResult {
  date: Moment
  end: Moment | null
  bodies: StationsForBody[]
}

const { data, error, loading, run, lastUrl } = useEndpoint<StationsResult>('/stations')

/** One tab per body, as on the Planet Timeline page. */
const activeTab = ref(0)
watch(data, (res) => {
  if (activeTab.value >= (res?.bodies.length ?? 0)) activeTab.value = 0
})

function bodyName(key: string): string {
  return reference.bodies.find((b) => b.key === key)?.name ?? key
}

/** The moment of the listing on screen, as a Julian Day. */
const listedAt = ref<number | null>(null)

/** Each row carries its event type, and the one nearest the moment in each body's table is marked. */
function rowClass(body: StationsForBody) {
  const at = listedAt.value
  const nearest = at === null || !body.stations.length ? null : body.stations.reduce((a, b) => (Math.abs(b.jd - at) < Math.abs(a.jd - at) ? b : a))
  return (row: { jd: number; type: string }) => `is-${row.type}${nearest && row.jd === nearest.jd ? ' is-nearest' : ''}`
}

// ---- The retrograde loop ----

/**
 * Days from one retrograde of a body to its next, roughly: the survey for a retrograde looks
 * this far ahead, and the step to the one before goes this far back.
 */
const SYNODIC_DAYS: Record<string, number> = { me: 116, ve: 584, ma: 780, ju: 399, sa: 378, ur: 370, ne: 368, pl: 367 }
const OTHER_SYNODIC_DAYS = 520
/** The survey's reach before and after its moment, in synodic periods. */
const SURVEY_BEFORE = 1.25
const SURVEY_AFTER = 1.35

/** A sample of a timeline seen from the Earth and from the Sun at once (`ps=hg`). */
interface TwoViewSample {
  jd: number
  geo?: Omit<MotionSample, 'jd' | 'helio'>
  helio?: MotionSample['helio']
}
interface LoopBody {
  key: string
  items: TwoViewSample[]
  stations?: MotionEvent[]
}
interface LoopResult {
  start_date: Moment
  bodies: LoopBody[]
}
/** A sparse timeline that lists the retrogrades round a moment, then the one chosen in full. */
const surveyQuery = useEndpoint<LoopResult>('/timeline')
const loopQuery = useEndpoint<LoopResult>('/timeline')
/** The body drawn, and the moment its retrograde is looked for at when that is not the page's. */
const loop = reactive({ body: '', anchor: null as number | null, repeat: false, zoom: false })
/** The bodies offered: those chosen in the form, or the planets when none of them is. */
const loopBodies = computed(() => (bodies.keys.length ? bodies.keys : OUTER_PLANETS))
const loopBody = computed(() => (loopBodies.value.includes(loop.body) ? loop.body : loopBodies.value[0]!))
/** The retrograde on show, from its shadow's start to its end. */
const loopCycle = ref<LoopCycle | null>(null)
const loopMissing = ref(false)

/**
 * A retrograde: its stations (`start`, `end`), its shadow (`from`, `to`) and the span drawn
 * for it, which runs from the fastest direct motion before it to the fastest after, so that
 * one retrograde's span takes up where the last one's ended.
 */
interface LoopCycle {
  from: number
  start: number
  end: number
  to: number
  drawnFrom: number
  drawnTo: number
}
/** The retrogrades in a survey's answer, each from the start of its shadow to the end. */
function cyclesOf(result: LoopResult | null, body: string): LoopCycle[] {
  const events = result?.bodies.find((b) => b.key === body)?.stations ?? []
  return events
    .filter((e) => e.type === 'retro-start')
    .flatMap((s) => {
      const e = events.find((x) => x.type === 'retro-end' && x.jd > s.jd)
      if (!e) return []
      const from = events.filter((x) => x.type === 'shadow-start' && x.jd < s.jd).at(-1)?.jd ?? s.jd
      const to = events.find((x) => x.type === 'shadow-end' && x.jd > e.jd)?.jd ?? e.jd
      // Where a peak is not listed, twice the time from the shadow's edge to the station is drawn instead.
      const margin = Math.max(4, (to - from) * 0.1)
      const drawnFrom = events.filter((x) => x.type === 'peak' && x.jd < s.jd).at(-1)?.jd ?? s.jd - 2 * (s.jd - from + margin)
      const drawnTo = events.find((x) => x.type === 'peak' && x.jd > e.jd)?.jd ?? e.jd + 2 * (to - e.jd + margin)
      return [{ from, start: s.jd, end: e.jd, to, drawnFrom, drawnTo }]
    })
}

async function submitLoop() {
  const body = loopBody.value
  const at = loop.anchor ?? momentJd()
  const synodic = SYNODIC_DAYS[body] ?? OTHER_SYNODIC_DAYS
  // Far enough back and on for the peaks either side of the retrograde round the moment.
  const from = jd6(at - synodic * SURVEY_BEFORE)
  // One sample in fifty days: the survey is asked for its list of stations alone.
  await surveyQuery.run({ bodies: body, jd: from, days: Math.round(synodic * (SURVEY_BEFORE + SURVEY_AFTER)), pd: 0.02, stations: 1 })
  const survey = surveyQuery.data.value
  // Nothing came, as when a page opens on nothing kept, or an older answer is still on show.
  if (!survey || survey.bodies[0]?.key !== body || Math.abs(survey.start_date.jd - from) > 1e-5) return
  const cycles = cyclesOf(survey, body)
  // The retrograde whose span holds the moment, or the next one, or failing both the last.
  const cycle = cycles.find((c) => at >= c.drawnFrom && at < c.drawnTo) ?? cycles.find((c) => c.drawnFrom > at) ?? cycles.at(-1) ?? null
  loopCycle.value = cycle
  loopMissing.value = !cycle
  if (!cycle) return
  const span = cycle.drawnTo - cycle.drawnFrom
  // Seen from the Earth and from the Sun at once, with the Earth itself, for the orbits.
  loopQuery.run({ bodies: `${body},ea,su`, ps: 'hg', jd: jd6(cycle.drawnFrom), days: Number(span.toFixed(2)), pd: span < 100 ? 4 : span < 200 ? 2 : 1, stations: 1, pheno: 1 })
}
const jd6 = (jd: number) => Number(jd.toFixed(6))

/** Draws another body's retrograde, or the one before or after the one on show. */
function chooseLoopBody(key: string) {
  loop.body = key
  loop.anchor = null
  runButton.value?.send('kept')
}
function stepLoop(direction: 1 | -1) {
  const cycle = loopCycle.value
  if (!cycle) return
  loop.anchor = direction > 0 ? cycle.drawnTo + 1 : cycle.drawnFrom - 1
  runButton.value?.send('kept')
}
// Another moment in the form looks for the retrograde round it.
watch(
  () => [moment.mode, moment.dt, moment.jd],
  () => (loop.anchor = null),
)
const loopLoading = computed(() => surveyQuery.loading.value || loopQuery.loading.value)
const loopError = computed(() => surveyQuery.error.value ?? loopQuery.error.value)
/** The full answer, once it is the chosen body's. */
const loopData = computed(() => (loopQuery.data.value?.bodies[0]?.key === loopBody.value ? loopQuery.data.value : null))
/** Its bodies as the drawings read them: each sample's view from the Earth, with the one from the Sun beside it. */
const loopSeries = computed(() =>
  (loopData.value?.bodies ?? []).map((body) => ({
    ...body,
    items: body.items.map((item) => ({ ...(item.geo ?? {}), jd: item.jd, helio: item.helio }) as MotionSample),
  })),
)
const date = useDateFormat()

/** The button that sends the query, so that choosing a pane can press it. */
const runButton = ref<InstanceType<typeof RunButton> | null>(null)
// Choosing a pane shows the kept answer, or asks where there is none.
watch(
  activePane,
  (now, before) => {
    // From one drawing to another the answer on show stays, and its moment with it.
    if (TABS[now]?.key !== 'stations' && TABS[before]?.key !== 'stations' && loopData.value) return
    runButton.value?.send('kept')
  },
  { flush: 'post' },
)

/** The types of the two turning points, where a retrograde or a direct phase begins. */
const TURNING = ['retro-start', 'retro-end']
/**
 * A body's stations as rows. Each has the days to the next station; a turning point also has
 * the length of the phase it opens, retrograde or direct, which runs to the next turning
 * point. Either is null where the listing ends first.
 */
function stationRows(body: StationsForBody) {
  return body.stations.map((station, i) => {
    const next = body.stations[i + 1]
    const turn = TURNING.includes(station.type) ? body.stations.slice(i + 1).find((s) => TURNING.includes(s.type)) : undefined
    return { ...station, phase_days: turn ? turn.jd - station.jd : null, next_days: next ? next.jd - station.jd : null }
  })
}

function submit() {
  if (drawn.value) {
    submitLoop()
    return
  }
  const at = momentJd()
  listedAt.value = at
  if (listing.mode === 'years' || listing.mode === 'days') {
    const before = daysBefore.value ?? 0
    run({ bodies: bodies.keys, jd: jd6(at - before), days: Number((daysAhead.value + before).toFixed(4)), ...scaleParams(moment) })
    return
  }
  const start = listing.mode === 'dt' ? dateTimeStringToJul(startDt.value) : startJd.value
  run({ bodies: bodies.keys, jd: jd6(isNumber(start) ? start : at - START_DAYS_BEFORE), jd2: jd6(at), ...scaleParams(moment) })
}

/** Rows on a page of the tables: the setting, which also hides the pagination of a short table. */
const perPage = usePerPage()
</script>

<template>
  <section class="view-page view-stations">

  <ControlPanel>
    <BodySelect v-if="pane === 'stations'" v-model="bodies.keys" view="stations" :exclude="NO_STATIONS" />
    <MomentFields :form="moment" />
    <b-field v-if="pane === 'stations'" class="listing-fields" label="Listing" grouped group-multiline>
      <b-field class="listing-mode" label="Listing mode" label-position="on-border">
        <b-select size="is-small" v-model="listing.mode">
          <option value="years" title="Years ahead of the moment">Years</option>
          <option value="days" title="Days ahead of the moment">Days</option>
          <option value="dt" title="From a start date up to the moment">Start date</option>
          <option value="jd" title="From a start Julian Day up to the moment">Start JD</option>
        </b-select>
      </b-field>
      <template v-if="listing.mode === 'years' || listing.mode === 'days'">
        <b-field v-if="listing.mode === 'years'" class="span-amount" label="Years ahead" label-position="on-border">
          <b-numberinput size="is-small" v-model="listing.years" :min="0" step="any" :controls="false" />
        </b-field>
        <b-field v-else class="span-amount" label="Days ahead" label-position="on-border">
          <b-numberinput size="is-small" v-model="listing.days" :min="0" step="any" :controls="false" />
        </b-field>
        <b-field
          class="span-amount listing-before"
          :class="{ 'is-manual': listing.before !== null }"
          label="Days before"
          label-position="on-border"
          title="Days before the moment at which the listing starts: 30 for each year ahead, in proportion, and at least 2. Type another to override; clear the box to return to the rule."
        >
          <b-numberinput size="is-small" v-model="daysBefore" :min="0" step="any" :controls="false" />
        </b-field>
      </template>
      <b-field v-else-if="listing.mode === 'dt'" label="Start (UTC)" label-position="on-border" title="The listing runs from here to the moment. Read as UTC; 60 days before the moment until changed.">
        <b-input size="is-small" v-model="startDt" type="datetime-local" step="1" />
      </b-field>
      <b-field v-else label="Start Julian Day (UT)" label-position="on-border" title="The listing runs from here to the moment; 60 days before the moment until changed.">
        <b-numberinput size="is-small" v-model="startJd" step="any" :controls="false" />
      </b-field>
    </b-field>
    <RunButton ref="runButton" :loading="drawn ? loopLoading : loading" @click="submit" />
  </ControlPanel>

  <b-tabs v-model="activePane" size="is-small" :animated="false" class="rise-sets-tabs stations-panes">
  <b-tab-item :label="TABS[0].label" :icon="TABS[0].icon">
    <InfoNote>
      One body's path across the sky through the retrograde at the moment, or the next one: from its fastest direct motion before to its fastest after, where the next one takes over.
      At the end the next retrograde plays, unless Repeat is ticked.
      Drag the line at the foot to move through the span.
    </InfoNote>
  </b-tab-item>
  <b-tab-item :label="TABS[1].label" :icon="TABS[1].icon">
    <InfoNote>
      The same retrograde along a line of time: the shadows and the retrograde rise over it, with the dates of the stations, of the meeting with the Sun and of each change of sign.
      The height of the hill stands for the phase alone.
    </InfoNote>
  </b-tab-item>
  <b-tab-item :label="TABS[2].label" :icon="TABS[2].icon">
    <InfoNote>
      The same retrograde seen from above the Sun: the Earth and the body on their orbits, and the line of sight from the one through the other, which swings back as the faster overtakes the slower.
    </InfoNote>
  </b-tab-item>
  <b-tab-item :label="TABS[3].label" :icon="TABS[3].icon">
  <InfoNote>Each body's retrograde and direct stations around a moment, with its speed at the start of the listing.</InfoNote>

  <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
    <template #summary>
      Stations from <UtcTime :value="(data as StationsResult).date" />
      <template v-if="(data as StationsResult).end"> to <UtcTime :value="(data as StationsResult).end!" /></template>
    </template>
    <template #default>
      <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs">
        <b-tab-item v-for="body in (data as StationsResult).bodies" :key="body.key" :label="withBodySymbol(body.key, bodyName(body.key))"><template #header><span><GlyphText :text="withBodySymbol(body.key, bodyName(body.key))" /></span></template>
          <p class="result-summary">
            At the start of the listing: {{ body.retrograde ? 'retrograde' : 'direct' }}, speed {{ round(body.speed) }}° per day
          </p>
          <b-table :data="stationRows(body)" :row-class="rowClass(body)" striped narrowed :paginated="body.stations.length > perPage" :per-page="perPage" class="jd-table">
            <template #bottom-left><RowsPerPage /></template>
            <b-table-column field="utc" label="When" v-slot="props"><UtcTime :value="props.row" /></b-table-column>
            <b-table-column field="type" label="Event" v-slot="props"><span class="station-event" :class="`is-${props.row.type}`">{{ stationTypeName(props.row.type) }}</span></b-table-column>
            <b-table-column field="speed" label="Speed at station" numeric v-slot="props">{{ round(props.row.speed) }}</b-table-column>
            <b-table-column field="phase_days" label="Phase length" numeric v-slot="props">
              <span v-if="props.row.phase_days !== null" class="station-duration" :title="props.row.type === 'retro-start' ? 'How long the retrograde lasts' : 'How long the direct phase lasts'">{{ formatDaysHoursMinutes(props.row.phase_days) }}</span>
            </b-table-column>
            <b-table-column field="next_days" label="To next station" numeric v-slot="props">
              <span v-if="props.row.next_days !== null" class="station-duration">{{ formatDaysHoursMinutes(props.row.next_days) }}</span>
            </b-table-column>
            <template #empty>No stations in this range.</template>
          </b-table>
        </b-tab-item>
      </b-tabs>
    </template>
  </ResultPanel>
  </b-tab-item>
  </b-tabs>
  <div v-if="drawn" ref="drawing" class="stations-drawing fullscreen-view">
    <div class="retro-loop-bodies buttons has-addons">
      <b-button v-for="key in loopBodies" :key="key" size="is-small" :type="key === loopBody ? 'is-primary' : undefined" @click="chooseLoopBody(key)">
        <GlyphText :text="withBodySymbol(key, bodyName(key))" />
      </b-button>
    </div>
    <ResultPanel :data="loopMissing ? null : loopData" :error="loopError" :loading="loopLoading" :last-url="loopQuery.lastUrl.value">
      <template v-if="loopCycle" #summary>
        <GlyphText :text="withBodySymbol(loopBody, bodyName(loopBody))" /> retrograde from {{ date.date(loopCycle.start) }} to {{ date.date(loopCycle.end) }} (UTC)
      </template>
      <template #default>
        <RetrogradeLoop v-if="loopData" :body="loopBody" :name="bodyName(loopBody)" :bodies="loopSeries" :view="pane === 'phases' ? 'phases' : pane === 'orbits' ? 'orbits' : 'loop'" :active="drawn" v-model:repeat="loop.repeat" v-model:zoom="loop.zoom" :fullscreen="fullscreen.active.value" @previous="stepLoop(-1)" @next="stepLoop(1)" @toggle-fullscreen="fullscreen.toggle" />
      </template>
    </ResultPanel>
    <p v-if="loopMissing && !loopLoading" class="retro-loop-none">No retrograde of {{ bodyName(loopBody) }} was found near this moment.</p>
  </div>
  </section>
</template>
