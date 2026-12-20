<script setup lang="ts">
import ControlPanel from '../components/ControlPanel.vue'
import { usePerPage } from '../lib/paging'
import RowsPerPage from '../components/RowsPerPage.vue'
import { useAyanamshaKey } from '../lib/queryForms'
import BodyKey from '../components/BodyKey.vue'
import RunButton from '../components/RunButton.vue'
import { ayanamshaLabel } from '../lib/zodiac'
import { useReferenceStore } from '../stores/reference'
import { computed, reactive, ref, watch } from 'vue'
import SheetSource from '../components/SheetSource.vue'
import { useEndpoint } from '../api/useEndpoint'
import { CORE_BODY_KEYS } from '../stores/reference'
import { aspectsParam, momentParams, useMomentForm } from '../lib/queryForms'
import { usePreferencesStore, type AspectDef } from '../stores/preferences'
import MomentFields from '../components/MomentFields.vue'
import BodySelect from '../components/BodySelect.vue'
import { initialBodies } from '../lib/bodySets'
import AyanamshaSelect from '../components/AyanamshaSelect.vue'
import AspectName from '../components/AspectName.vue'
import { divergenceBetween } from '../lib/aspects'
import AspectOrbsEditor from '../components/AspectOrbsEditor.vue'
import UtcTime from '../components/UtcTime.vue'
import RecordTime from '../components/RecordTime.vue'
import ResultPanel from '../components/ResultPanel.vue'
import DegreeValue from '../components/DegreeValue.vue'
import { round, roundSigned } from '../lib/format'
import { bodyKeys, chartsItems, chartsSheet, copyText, download, downloadCsv, toJsonLines, toTsv, type ChartListing } from '../lib/exportData'
import type { AspectTarget, BulkChart, BulkError, BulkLabel, BulkMatch, SheetSummary } from '../api/types'

type BulkKind = 'charts' | 'pairs' | 'one-to-many' | 'many-to-many'

const PATHS: Record<BulkKind, string> = {
  charts: '/bulk/charts',
  pairs: '/bulk/aspects/pairs',
  'one-to-many': '/bulk/aspects/one-to-many',
  'many-to-many': '/bulk/aspects/many-to-many',
}

const A = { ref: 'RecordA', lat: 62.1854, lng: 16.6714, dt: '1973-04-17T11:23:19Z', tags: { sex: 'm' } }
const B = { ref: 'RecordB', lat: 44.8993, lng: 12.39373, dt: '1976-12-08T17:39:45Z', tags: { sex: 'f' } }
const C = { ref: 'RecordC', lat: 48.1462, lng: 11.38975, dt: '1969-07-06T09:24:37Z', tags: { sex: 'f' } }

const EXAMPLES: Record<BulkKind, string> = {
  charts: JSON.stringify([A, B, C], null, 1),
  pairs: JSON.stringify([{ a: A, b: B }, { a: A, b: C }], null, 1),
  'one-to-many': JSON.stringify({ source: A, target: [B, C] }, null, 1),
  'many-to-many': JSON.stringify([A, B, C], null, 1),
}

const prefs = usePreferencesStore()
const moment = useMomentForm()
const aya = useAyanamshaKey()
const form = reactive({
  kind: 'charts' as BulkKind,
  source: 'json' as 'json' | 'sheet',
  body: EXAMPLES.charts,
  bodies: initialBodies('bulk.a', CORE_BODY_KEYS),
  bodies2: initialBodies('bulk.b', []),
  ps: 'topo' as 'geo' | 'topo',
  tags: '',
  prog: '',
})
const aspects = reactive<{ defs: AspectDef[] }>({ defs: prefs.aspects.map((a) => ({ ...a })) })
const parseError = reactive({ message: '' })
const sheet = ref<InstanceType<typeof SheetSource> | null>(null)

const isAspects = computed(() => form.kind !== 'charts')

// Swap in the example for the newly chosen endpoint, unless the records have been edited.
watch(
  () => form.kind,
  (kind, previous) => {
    if (form.body.trim() === '' || form.body === EXAMPLES[previous]) form.body = EXAMPLES[kind]
  },
)

interface BulkResult {
  ps: string
  sidereal: string | null
  count: number
  bodies?: string[]
  bodies2?: string[]
  targets?: AspectTarget[]
  progressed?: { date: { jd: number }; a: string; b: string }
  source?: BulkLabel
  charts?: BulkChart[]
  matches?: BulkMatch[]
  errors: BulkError[]
  /** Present when the records came from a spreadsheet. */
  sheet?: SheetSummary
}

const reference = useReferenceStore()
const { data, error, loading, run, lastUrl } = useEndpoint<BulkResult>(PATHS.charts)

const chartRows = computed(() =>
  (data.value?.charts ?? []).flatMap((chart) => chart.bodies.map((body) => ({ ref: chart.ref, when: chart.date, tzo: chart.tzo, engine: chart.engine, ...body }))),
)

const matchRows = computed(() => {
  const res = data.value
  if (!res?.matches) return []
  return res.matches.flatMap((match) =>
    match.aspects.map((hit) => ({
      ref_a: match.a?.ref ?? res.source?.ref ?? '',
      ref_b: match.b?.ref ?? match.ref ?? '',
      closest: match.closest,
      ...hit,
    })),
  )
})

/** How the charts are listed: the table on screen and every export follow it. */
const listing = ref<ChartListing>('by_body')
const LISTINGS: { value: ChartListing; label: string; file: string; title: string }[] = [
  { value: 'by_body', label: 'Per record / body', file: 'by-body', title: 'One row for each record and body' },
  { value: 'by_record', label: 'Per record, expanded', file: 'by-record', title: "One row for each record, with each body's values in its own columns: ma_lng, ma_lat…" },
  { value: 'by_record_lng', label: 'Per record, longitudes only', file: 'longitudes', title: 'One row for each record, with one longitude column for each body: su_lng, mo_lng…' },
]
/** The body values shown side by side in the expanded listing; the exports hold them all. */
const EXPANDED_FIELDS = [
  { field: 'lng', label: 'lng' },
  { field: 'lat', label: 'lat' },
  { field: 'lng_speed', label: 'speed' },
  { field: 'dist', label: 'dist' },
] as const

const chartKeys = computed(() => bodyKeys(data.value?.charts ?? []))
/** One row for each record, its bodies by key, for the two per-record listings. */
const recordRows = computed(() =>
  (data.value?.charts ?? []).map((chart) => ({ ref: chart.ref, when: chart.date, tzo: chart.tzo, engine: chart.engine, bodies: Object.fromEntries(chart.bodies.map((body) => [body.key, body])) })),
)

/** What the saved files are called: after the spreadsheet the records came from, or `bulk`. */
const exportName = computed(() => (data.value?.sheet?.file ?? 'bulk').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-') || 'bulk')
const copied = ref('')

/** Saves every chart of the result, not only the page on screen, in the listing chosen. */
function saveCharts(format: 'csv' | 'json' | 'jsonl') {
  const charts = data.value?.charts ?? []
  const name = `${exportName.value}-charts-${LISTINGS.find((l) => l.value === listing.value)?.file ?? 'by-body'}`
  if (format === 'csv') downloadCsv(`${name}.csv`, chartsSheet(charts, listing.value))
  if (format === 'json') download(`${name}.json`, JSON.stringify(chartsItems(charts, listing.value), null, 1), 'application/json')
  if (format === 'jsonl') download(`${name}.jsonl`, toJsonLines(chartsItems(charts, listing.value)), 'application/x-ndjson')
}

/** The most body values that are put on the clipboard (50,000 rows per body): beyond this a paste stalls, and a file is the better way. */
const MAX_COPY_VALUES = 350_000
/** Rows a copy would hold in the listing chosen, and the body values in them. */
const copySize = computed(() => {
  const charts = data.value?.charts ?? []
  const bodies = charts.reduce((sum, chart) => sum + chart.bodies.length, 0)
  return listing.value === 'by_record_lng' ? { rows: charts.length, values: bodies } : { rows: listing.value === 'by_body' ? bodies : charts.length, values: bodies * 7 }
})
const tooManyToCopy = computed(() => copySize.value.values > MAX_COPY_VALUES)

/** Puts every row on the clipboard, tab-separated, to paste into a spreadsheet. */
async function copyCharts() {
  if (tooManyToCopy.value) return
  const sheet = chartsSheet(data.value?.charts ?? [], listing.value)
  copied.value = (await copyText(toTsv(sheet))) ? `Copied ${sheet.rows.length.toLocaleString('en')} rows: paste into a spreadsheet.` : 'The browser would not allow copying: download the CSV instead.'
  setTimeout(() => (copied.value = ''), 6000)
}

function submit() {
  let body: unknown
  if (form.source === 'sheet') {
    // The file goes up again with the mapping settled in the preview.
    body = sheet.value?.formData()
    if (!body) {
      parseError.message = 'Choose a spreadsheet first.'
      return
    }
    parseError.message = ''
  } else {
    try {
      body = JSON.parse(form.body)
      parseError.message = ''
    } catch (err) {
      parseError.message = `The records are not valid JSON: ${err instanceof Error ? err.message : String(err)}`
      return
    }
  }
  run(
    {
      bodies: form.bodies,
      ps: form.ps,
      aya: aya.value,
      sid: aya.value ? 1 : undefined,
      ...(isAspects.value
        ? {
            bodies2: form.bodies2,
            aspects: aspectsParam(aspects.defs),
            prog: form.prog,
            ...(form.prog ? momentParams(moment) : {}),
          }
        : {}),
      // The tag filter is not applied to pairs.
      tags: form.kind === 'pairs' ? undefined : form.tags,
    },
    { path: form.source === 'sheet' ? `${PATHS[form.kind]}/sheet` : PATHS[form.kind], body },
  )
}

/** Rows on a page of the tables: the setting, which also hides the pagination of a short table. */
const perPage = usePerPage()
</script>

<template>
  <section class="view-page view-bulk">

    <ControlPanel>
      <b-field label="Endpoint" label-position="on-border">
        <b-select size="is-small" v-model="form.kind">
          <option value="charts">Charts</option>
          <option value="pairs">Aspects: pairs</option>
          <option value="one-to-many">Aspects: one to many</option>
          <option value="many-to-many">Aspects: many to many</option>
        </b-select>
      </b-field>
      <BodySelect v-model="form.bodies" view="bulk.a" :label="isAspects ? 'Bodies (chart A)' : 'Bodies'" />
      <BodySelect v-if="isAspects" v-model="form.bodies2" view="bulk.b" label="Bodies (chart B, empty = same)" />
      <b-field label="Perspective" label-position="on-border">
        <b-select size="is-small" v-model="form.ps">
          <option value="topo">Topocentric</option>
          <option value="geo">Geocentric</option>
        </b-select>
      </b-field>
      <AyanamshaSelect v-model="aya" />
      <b-field v-if="form.kind !== 'pairs'" label="Tag filter (key:value,…)" label-position="on-border">
        <b-input size="is-small" v-model="form.tags" placeholder="sex:f" />
      </b-field>
      <template v-if="isAspects">
        <b-field label="Progressed" label-position="on-border">
          <b-select size="is-small" v-model="form.prog">
            <option value="">Natal charts</option>
            <option value="a">Chart A progressed</option>
            <option value="b">Chart B progressed</option>
            <option value="ab">Both progressed</option>
          </b-select>
        </b-field>
        <MomentFields v-if="form.prog" :form="moment" label="Progressed to" />
        <AspectOrbsEditor v-model="aspects.defs" />
      </template>
      <b-field class="bulk-source">
        <b-radio-button v-model="form.source" native-value="json" size="is-small">JSON</b-radio-button>
        <b-radio-button v-model="form.source" native-value="sheet" size="is-small">Spreadsheet or CSV</b-radio-button>
      </b-field>
      <b-field v-if="form.source === 'json'" class="bulk-records" label="Records (JSON)">
        <b-input size="is-small" type="textarea" rows="7" v-model="form.body" spellcheck="false" />
      </b-field>
      <SheetSource v-else ref="sheet" class="bulk-sheet" :kind="form.kind" />
      <RunButton manual :loading="loading" @click="submit" />
    </ControlPanel>

    <p class="view-subtitle subtitle">Charts and aspect searches over many records (POST), from JSON or a spreadsheet. Record dates are UTC unless an offset is given.</p>

    <b-notification v-if="parseError.message" type="is-danger" :closable="false">{{ parseError.message }}</b-notification>

    <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
      <template #summary="{ data: res }">
        POST · {{ (res as BulkResult).ps }} · {{ (res as BulkResult).sidereal ? `sidereal (${ayanamshaLabel(reference.ayanamshaName((res as BulkResult).sidereal!))})` : 'tropical' }} ·
        {{ (res as BulkResult).count }} {{ (res as BulkResult).charts ? 'charts' : 'matches' }}
        <template v-if="(res as BulkResult).sheet">
          · {{ (res as BulkResult).sheet!.file }}: {{ (res as BulkResult).sheet!.used }} of {{ (res as BulkResult).sheet!.rows }} rows used<template
            v-if="(res as BulkResult).sheet!.blank"
            >, {{ (res as BulkResult).sheet!.blank }} blank</template
          >
        </template>
        <template v-if="(res as BulkResult).progressed">
          · progressed to <UtcTime :value="(res as BulkResult).progressed!.date" mode="utc" /> UTC (A {{ (res as BulkResult).progressed!.a }}, B
          {{ (res as BulkResult).progressed!.b }})
        </template>
      </template>
      <template #default="{ data: res }">

        <div v-if="(res as BulkResult).charts?.length" class="bulk-export">
          <b-field class="bulk-export-listing">
            <b-radio-button v-for="option in LISTINGS" :key="option.value" v-model="listing" :native-value="option.value" size="is-small" :title="option.title">{{ option.label }}</b-radio-button>
          </b-field>
          <span class="bulk-export-label">All {{ (res as BulkResult).count }} charts:</span>
          <b-button size="is-small" icon-left="download" title="Download as a CSV file, in the listing chosen" @click="saveCharts('csv')">CSV</b-button>
          <b-button
            size="is-small"
            icon-left="content-copy"
            :title="`Copy ${copySize.rows.toLocaleString('en')} rows, tab-separated, to paste into Google Sheets, LibreOffice Calc or Excel`"
            :disabled="tooManyToCopy"
            @click="copyCharts"
            >TSV</b-button
          >
          <b-button size="is-small" icon-left="download" title="Download as JSON, in the listing chosen" @click="saveCharts('json')">JSON</b-button>
          <b-button size="is-small" icon-left="download" title="Download as JSON, one item to a line" @click="saveCharts('jsonl')">JSONL</b-button>
          <span v-if="tooManyToCopy" class="bulk-export-copied">{{ copySize.rows.toLocaleString('en') }} rows are too many to copy: download the CSV.</span>
          <span v-if="copied" class="bulk-export-copied">{{ copied }}</span>
        </div>

        <template v-if="(res as BulkResult).charts">
          <b-table v-if="listing === 'by_body'" :data="chartRows" striped narrowed :paginated="chartRows.length > perPage" :per-page="perPage" pagination-size="is-small">
            <template #bottom-left><RowsPerPage /></template>
            <b-table-column field="ref" label="Record" v-slot="props">{{ props.row.ref }}</b-table-column>
            <b-table-column field="when" label="Date (UTC)" v-slot="props"><RecordTime :value="props.row.when" :tzo="props.row.tzo" /></b-table-column>
            <b-table-column field="key" label="Body" v-slot="props"><BodyKey :value="props.row.key" /></b-table-column>
            <b-table-column field="lng" label="Longitude" v-slot="props"><DegreeValue :value="props.row.lng" /></b-table-column>
            <b-table-column field="lat" label="Latitude" numeric v-slot="props">{{ round(props.row.lat) }}</b-table-column>
            <b-table-column field="lng_speed" label="Lng speed" numeric v-slot="props">{{ round(props.row.lng_speed) }}</b-table-column>
            <b-table-column field="dist" label="Distance" numeric v-slot="props">{{ round(props.row.dist, 6) }}</b-table-column>
            <b-table-column field="engine" label="Engine" v-slot="props">{{ props.row.engine }}</b-table-column>
          </b-table>

          <b-table v-else :key="listing" class="bulk-records-table" :data="recordRows" striped narrowed :paginated="recordRows.length > perPage" :per-page="perPage" pagination-size="is-small">
            <template #bottom-left><RowsPerPage /></template>
            <b-table-column field="ref" label="Record" sticky v-slot="props">{{ props.row.ref }}</b-table-column>
            <b-table-column field="when" label="Date (UTC)" v-slot="props"><RecordTime :value="props.row.when" :tzo="props.row.tzo" /></b-table-column>
            <template v-for="key in chartKeys" :key="key">
              <template v-if="listing === 'by_record'">
                <b-table-column v-for="column in EXPANDED_FIELDS" :key="`${key}-${column.field}`" :label="`${key} ${column.label}`" :numeric="column.field !== 'lng'">
                  <template #header><BodyKey :value="key" /> <span class="bulk-records-field">{{ column.label }}</span></template>
                  <template #default="props">
                    <template v-if="props.row.bodies[key]">
                      <DegreeValue v-if="column.field === 'lng'" :value="props.row.bodies[key].lng" />
                      <template v-else>{{ round(props.row.bodies[key][column.field], column.field === 'dist' ? 6 : undefined) }}</template>
                    </template>
                  </template>
                </b-table-column>
              </template>
              <b-table-column v-else :label="key">
                <template #header><BodyKey :value="key" /></template>
                <template #default="props"><DegreeValue v-if="props.row.bodies[key]" :value="props.row.bodies[key].lng" /></template>
              </b-table-column>
            </template>
            <b-table-column field="engine" label="Engine" v-slot="props">{{ props.row.engine }}</b-table-column>
          </b-table>
        </template>

        <b-table v-else :data="matchRows" striped narrowed :paginated="matchRows.length > perPage" :per-page="perPage" pagination-size="is-small">
          <template #bottom-left><RowsPerPage /></template>
          <b-table-column field="ref_a" label="Record A" v-slot="props">{{ props.row.ref_a }}</b-table-column>
          <b-table-column field="a" label="Body A" v-slot="props"><BodyKey :value="props.row.a" /></b-table-column>
          <b-table-column field="lng_a" label="Longitude A" v-slot="props"><DegreeValue :value="props.row.lng_a" /></b-table-column>
          <b-table-column field="ref_b" label="Record B" v-slot="props">{{ props.row.ref_b }}</b-table-column>
          <b-table-column field="b" label="Body B" v-slot="props"><BodyKey :value="props.row.b" /></b-table-column>
          <b-table-column field="lng_b" label="Longitude B" v-slot="props"><DegreeValue :value="props.row.lng_b" /></b-table-column>
          <b-table-column field="aspect" label="Aspect" v-slot="props"><AspectName :angle="props.row.aspect" /></b-table-column>
          <b-table-column field="orb" label="Orb" numeric v-slot="props">{{ round(props.row.orb, 2) }}</b-table-column>
          <b-table-column field="divergence" label="Divergence" numeric v-slot="props">{{ roundSigned(divergenceBetween(props.row.lng_a, props.row.lng_b, props.row.aspect), 3) }}</b-table-column>
          <template #empty><p class="has-text-grey">No aspects found.</p></template>
        </b-table>

        <template v-if="(res as BulkResult).errors.length">
          <p class="result-summary mt-4">Records left out ({{ (res as BulkResult).errors.length }})</p>
          <b-table :data="(res as BulkResult).errors" striped narrowed>
            <b-table-column field="ref" label="Record" v-slot="props">{{ props.row.row ? `row ${props.row.row}` : (props.row.ref ?? `#${props.row.index}`) }}</b-table-column>
            <b-table-column field="error" label="Error" v-slot="props">{{ props.row.error }}</b-table-column>
          </b-table>
        </template>
      </template>
    </ResultPanel>
  </section>
</template>
