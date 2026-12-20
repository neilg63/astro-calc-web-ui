<script setup lang="ts">
import { nakshatraName } from '../lib/lexicon'
import InfoNote from '../components/InfoNote.vue'
import ControlPanel from '../components/ControlPanel.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEndpoint } from '../api/useEndpoint'
import { momentParams, rangeEndParams, useMomentForm, useRangeEndForm } from '../lib/queryForms'
import { usePreferencesStore } from '../stores/preferences'
import { useReferenceStore } from '../stores/reference'
import { BODY_ALIASES, withBodySymbol } from '../lib/bodies'
import { ayanamshaLabel } from '../lib/zodiac'
import { formatFullDms } from '../lib/degrees'
import { formatJd, formatJdSpan, formatPercent, round } from '../lib/format'
import { usePerPage } from '../lib/paging'
import { useTimeBasis } from '../lib/timeBasis'
import { useDateFormat } from '../lib/dateFormat'
import MomentFields from '../components/MomentFields.vue'
import RangeEndFields from '../components/RangeEndFields.vue'
import LocationFields from '../components/LocationFields.vue'
import BodySelect from '../components/BodySelect.vue'
import { initialBodies } from '../lib/bodySets'
import BodyKey from '../components/BodyKey.vue'
import DegreeValue from '../components/DegreeValue.vue'
import RowsPerPage from '../components/RowsPerPage.vue'
import RunButton from '../components/RunButton.vue'
import ResultPanel from '../components/ResultPanel.vue'
import UtcTime from '../components/UtcTime.vue'
import type { AyanamshaValue, GeoJson, Moment, NakshatraEntry, NakshatraStep } from '../api/types'
import GlyphText from '../components/GlyphText.vue'

/**
 * The lunar mansions in two panes: the nakshatra each body is in at a moment, and each
 * body's passage through them from that moment on. Choosing a tab sends its query, unless
 * the answer to that very query is already kept: see `RunMode` in `useEndpoint`.
 */
const TABS = [
  { key: 'moment', label: 'Nakshatras', icon: 'star-crescent' },
  { key: 'timeline', label: 'Timeline', icon: 'star-shooting' },
] as const
type TabKey = (typeof TABS)[number]['key']

const route = useRoute()
const router = useRouter()
/** The tab in force is in the address (`?tab=timeline`), so that each can be linked to. */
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
const rangeEnd = useRangeEndForm()

onMounted(() => reference.loadAll())

/** The API's own default for nakshatras, used until another ayanamsha is chosen. */
const DEFAULT_AYANAMSHA = 'tc'

/** The nine grahas, in their traditional order: each has a nakshatra, the Moon's being the birth star. */
const GRAHAS = ['su', 'mo', 'ma', 'me', 'ju', 've', 'sa', 'ke', 'ra']
/** The timeline's own: the Moon first, then the Sun. */
const TIMELINE_BODIES = ['mo', 'su']

// The page keeps its own ayanamsha: a nakshatra always has one, whatever zodiac the other
// pages are set to. Each pane keeps its own bodies: all the grahas at a moment, but for the
// timeline the Moon and the Sun, the two that go through the nakshatras in order. The
// timeline's count is once round.
const form = reactive({
  bodies: initialBodies('nakshatras.moment', GRAHAS),
  timelineBodies: initialBodies('nakshatras.timeline', TIMELINE_BODIES, { order: TIMELINE_BODIES }),
  aya: prefs.ayanamshas[0] ?? DEFAULT_AYANAMSHA,
  num: 27,
})
/** The bodies of the pane on show. */
const bodies = computed({
  get: () => (tab.value === 'moment' ? form.bodies : form.timelineBodies),
  set: (keys: string[]) => {
    if (tab.value === 'moment') form.bodies = keys
    else form.timelineBodies = keys
  },
})

// ---- At a moment ----

interface NakshatraResult {
  date: Moment
  geo: GeoJson | null
  ps: string
  ayanamsha: AyanamshaValue
  /** Degrees in one nakshatra: 13°20′. */
  span: number
  bodies: NakshatraEntry[]
}

const momentQuery = useEndpoint<NakshatraResult>('/nakshatra')

const rows = computed<NakshatraEntry[]>(() => momentQuery.data.value?.bodies ?? [])

/** The Moon's row, when the Moon was asked for: the birth star of the moment. */
const moon = computed(() => rows.value.find((row) => row.key === 'mo'))

/** The ascendant is the one point here that needs a place. */
const needsPlace = computed(() => tab.value === 'moment' && form.bodies.includes('as'))

/** Names the row by its nakshatra (`nakshatra-1` Ashwini to `nakshatra-27` Revati), pada and lord; the Moon's is `is-moon`. */
function rowClass(row: NakshatraEntry): string {
  return `nakshatra-${row.num} pada-${row.pada} lord-${row.lord}${row.key === 'mo' ? ' is-moon' : ''}`
}

const basis = useTimeBasis()
const dates = useDateFormat()

/**
 * What a duration says on hover: the same in days, and the moment the body leaves the
 * nakshatra, in the times the table shows (UTC, local or Julian Day).
 */
function durationTooltip(row: NakshatraEntry): string {
  if (row.start_jd == null || row.end_jd == null) return ''
  const mode = basis.mode.value
  const zone = mode === 'jd' ? 'Julian Day (UT)' : mode === 'local' ? `local time, ${basis.offsetLabel.value}` : 'UTC'
  return `${round(row.end_jd - row.start_jd, 3)} days · leaves ${mode === 'local' ? dates.dateTime(row.end_jd, basis.offset.value ?? 0) : formatJd(row.end_jd, mode)} (${zone})`
}

// ---- The timeline ----

interface NakshatraTimelineResult {
  date: Moment
  start_date: Moment
  end_date: Moment | null
  ps: string
  ayanamsha: AyanamshaValue
  /** Degrees in one nakshatra: 13°20′. */
  span: number
  bodies: { key: string; items: NakshatraStep[] }[]
}

/** A table row: a nakshatra entered, with the moment the body moves on. */
type StepRow = NakshatraStep & { end_jd: number | null; current: boolean }

const timelineQuery = useEndpoint<NakshatraTimelineResult>('/nakshatras')

/** The count of the listing shown; null when it runs to an end date. */
const listed = ref<{ num: number | null } | null>(null)

/** The body on show in the Timeline pane. */
const bodyTab = ref(0)
watch(timelineQuery.data, (res) => {
  if (bodyTab.value >= (res?.bodies.length ?? 0)) bodyTab.value = 0
})

/**
 * Each body's rows, each ending when the next begins. An open-ended request asks for one
 * more than the count, so the last row shown has its end too.
 */
const bodyTabs = computed(() =>
  (timelineQuery.data.value?.bodies ?? []).map((body) => {
    const count = listed.value?.num ?? body.items.length
    const steps: StepRow[] = body.items.slice(0, count).map((item, i) => ({ ...item, end_jd: body.items[i + 1]?.start_jd ?? null, current: i === 0 }))
    return { key: body.key, rows: steps, retrograde: steps.some((row) => row.direct === false) }
  }),
)

function bodyName(key: string): string {
  return BODY_ALIASES[key] ?? reference.bodies.find((b) => b.key === key)?.name ?? key
}

/**
 * Names the row by its nakshatra (`nakshatra-1` Ashwini to `nakshatra-27` Revati) and lord,
 * marks the one in force (`is-current`) and one entered moving backwards (`is-retrograde`).
 */
function stepRowClass(row: StepRow): string {
  return `nakshatra-${row.num} lord-${row.lord}${row.current ? ' is-current' : ''}${row.direct === false ? ' is-retrograde' : ''}`
}

/** Rows on a page of the tables: the setting, which also hides the pagination of a short table. */
const perPage = usePerPage()

// ---- Sending ----

const loading = computed(() => (tab.value === 'moment' ? momentQuery.loading.value : timelineQuery.loading.value))

/** The button that sends the query, so that choosing a tab can press it. */
const runButton = ref<InstanceType<typeof RunButton> | null>(null)
// Choosing a tab shows the kept answer, or asks where there is none.
watch(activeTab, () => runButton.value?.send('kept'), { flush: 'post' })

function submit() {
  if (tab.value === 'moment') {
    momentQuery.run({ bodies: form.bodies, ...momentParams(moment), aya: form.aya, loc: needsPlace.value ? prefs.loc : undefined })
    return
  }
  const end = rangeEndParams(rangeEnd)
  const openEnded = Object.keys(end).length === 0
  listed.value = { num: openEnded ? form.num : null }
  timelineQuery.run({ bodies: form.timelineBodies, ...momentParams(moment), ...end, num: openEnded ? form.num + 1 : undefined, aya: form.aya })
}
</script>

<template>
  <section class="view-page view-nakshatras">
    <ControlPanel>
      <BodySelect :key="tab" v-model="bodies" :view="`nakshatras.${tab}`" :order="tab === 'moment' ? undefined : TIMELINE_BODIES" perspective="geo" />
      <MomentFields :form="moment" />
      <RangeEndFields v-if="tab === 'timeline'" :form="rangeEnd" />
      <b-field grouped group-multiline>
        <b-field v-if="tab === 'timeline'" label="Count (when open-ended)" label-position="on-border">
          <b-numberinput size="is-small" v-model="form.num" :min="1" :max="999" :controls="false" />
        </b-field>
        <b-field class="ayanamsha-select" label="Ayanamsha" label-position="on-border">
          <b-select v-model="form.aya" size="is-small">
            <option v-for="a in reference.ayanamshas" :key="a.key" :value="a.key">{{ ayanamshaLabel(a) }}</option>
          </b-select>
        </b-field>
      </b-field>
      <LocationFields v-if="needsPlace" />
      <RunButton ref="runButton" :loading="loading" @click="submit" />
    </ControlPanel>

    <b-tabs v-model="activeTab" size="is-small" :animated="false" class="rise-sets-tabs nakshatra-tabs">
      <b-tab-item :label="TABS[0].label" :icon="TABS[0].icon">
        <InfoNote>The 27 lunar mansions: 13°20′ divisions of the sidereal zodiac, each of four padas. Every graha has one, with the time it entered and how long it stays; the Moon's at birth is the birth star.</InfoNote>
        <ResultPanel :data="momentQuery.data.value" :error="momentQuery.error.value" :loading="momentQuery.loading.value" :last-url="momentQuery.lastUrl.value">
          <template #summary="{ data: res }">
            geocentric · sidereal ({{ ayanamshaLabel((res as NakshatraResult).ayanamsha) }}, {{ round((res as NakshatraResult).ayanamsha.value, 4) }}°)
          </template>
          <template #default="{ data: res }">
            <p v-if="moon" class="nakshatra-moon mb-2">
              Moon in <strong>{{ nakshatraName(moon.num) }}</strong>, pada {{ moon.pada }} · lord <BodyKey :value="moon.lord" named />
              <template v-if="moon.start_jd != null && moon.end_jd != null"> · entered <UtcTime :value="moon.start_jd" /> for {{ formatJdSpan(moon.start_jd, moon.end_jd) }}</template>
            </p>
            <b-table class="nakshatras-table" :data="rows" :row-class="rowClass" striped narrowed>
              <b-table-column field="key" label="Body" v-slot="props"><BodyKey :value="props.row.key" /></b-table-column>
              <b-table-column field="lng" label="Longitude" v-slot="props">
                <DegreeValue :value="props.row.lng" :ayanamsha="ayanamshaLabel((res as NakshatraResult).ayanamsha)" />
              </b-table-column>
              <b-table-column field="num" label="#" numeric v-slot="props">{{ props.row.num }}</b-table-column>
              <b-table-column field="num" label="Nakshatra" v-slot="props"><span class="nakshatra-name">{{ nakshatraName(props.row.num) }}</span></b-table-column>
              <b-table-column field="pada" label="Pada" numeric v-slot="props">{{ props.row.pada }}</b-table-column>
              <b-table-column field="lord" label="Lord" v-slot="props"><BodyKey :value="props.row.lord" /></b-table-column>
              <b-table-column field="degrees" label="Within" numeric v-slot="props">
                <span class="nakshatra-degrees" :title="`${round(props.row.degrees, 4)}° of ${formatFullDms((res as NakshatraResult).span)}`">{{ formatFullDms(props.row.degrees) }}</span>
              </b-table-column>
              <b-table-column field="fraction" label="Elapsed" numeric v-slot="props">{{ formatPercent(props.row.fraction) }}</b-table-column>
              <b-table-column field="start_jd" label="Entered" v-slot="props">
                <UtcTime v-if="props.row.start_jd != null" class="nakshatra-start" :value="props.row.start_jd" />
                <span v-else class="nakshatra-start is-unknown">—</span>
              </b-table-column>
              <b-table-column field="end_jd" label="Duration" numeric v-slot="props">
                <b-tooltip v-if="props.row.start_jd != null && props.row.end_jd != null" class="nakshatra-duration" :label="durationTooltip(props.row)" position="is-top" dashed>
                  {{ formatJdSpan(props.row.start_jd, props.row.end_jd) }}
                </b-tooltip>
                <span v-else class="nakshatra-duration is-unknown">—</span>
              </b-table-column>
            </b-table>
          </template>
        </ResultPanel>
      </b-tab-item>

      <b-tab-item :label="TABS[1].label" :icon="TABS[1].icon">
        <InfoNote>
          Each body's passage through the 27 nakshatras: the moment it enters each one and how long it stays. A planet that turns retrograde steps back into the one before.
        </InfoNote>
        <ResultPanel :data="timelineQuery.data.value" :error="timelineQuery.error.value" :loading="timelineQuery.loading.value" :last-url="timelineQuery.lastUrl.value">
          <template #summary="{ data: res }">
            geocentric · sidereal ({{ ayanamshaLabel((res as NakshatraTimelineResult).ayanamsha) }}, {{ round((res as NakshatraTimelineResult).ayanamsha.value, 4) }}°)
          </template>
          <template #default>
            <b-tabs v-model="bodyTab" size="is-small" :animated="false" class="rise-sets-tabs nakshatra-timeline-tabs">
              <b-tab-item v-for="body in bodyTabs" :key="body.key" :label="withBodySymbol(body.key, bodyName(body.key))"><template #header><span><GlyphText :text="withBodySymbol(body.key, bodyName(body.key))" /></span></template>
                <b-table class="jd-table nakshatra-timeline-table" :data="body.rows" :row-class="stepRowClass" striped narrowed hoverable :paginated="body.rows.length > perPage" :per-page="perPage">
                  <template #bottom-left><RowsPerPage /></template>
                  <b-table-column field="num" label="#" numeric v-slot="props">{{ props.row.num }}</b-table-column>
                  <b-table-column field="num" label="Nakshatra" v-slot="props"><span class="nakshatra-name">{{ nakshatraName(props.row.num) }}</span></b-table-column>
                  <b-table-column field="lord" label="Lord" v-slot="props"><BodyKey :value="props.row.lord" /></b-table-column>
                  <b-table-column field="start_jd" label="Entered" v-slot="props">
                    <UtcTime v-if="props.row.start_jd != null" class="nakshatra-start" :value="props.row.start_jd" />
                    <span v-else class="nakshatra-start is-unknown">—</span>
                  </b-table-column>
                  <b-table-column field="end_jd" label="Duration" numeric v-slot="props">
                    <span class="nakshatra-duration" :class="{ 'is-unknown': props.row.start_jd == null || props.row.end_jd == null }">{{ formatJdSpan(props.row.start_jd, props.row.end_jd) }}</span>
                  </b-table-column>
                  <b-table-column field="direct" label="Motion" :visible="body.retrograde" v-slot="props">
                    <span v-if="props.row.direct === false" class="nakshatra-motion is-retrograde" title="Entered moving backwards, at its end">℞ retrograde</span>
                    <span v-else-if="props.row.direct" class="nakshatra-motion is-direct">direct</span>
                  </b-table-column>
                </b-table>
              </b-tab-item>
            </b-tabs>
          </template>
        </ResultPanel>
      </b-tab-item>
    </b-tabs>
  </section>
</template>
