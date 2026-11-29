<script setup lang="ts">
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
import AyanamshaSelect from '../components/AyanamshaSelect.vue'
import AspectOrbsEditor from '../components/AspectOrbsEditor.vue'
import UtcTime from '../components/UtcTime.vue'
import ResultPanel from '../components/ResultPanel.vue'
import DegreeValue from '../components/DegreeValue.vue'
import { round } from '../lib/format'
import { chartsByBody, chartsByRecord, copyText, download, downloadCsv, toJsonLines, toTsv } from '../lib/exportData'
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
  bodies: [...CORE_BODY_KEYS],
  bodies2: [] as string[],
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
  progressed?: { date: { jd: number; utc: string | null; unix: number | null }; a: string; b: string }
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
  (data.value?.charts ?? []).flatMap((chart) => chart.bodies.map((body) => ({ ref: chart.ref, when: chart.date, engine: chart.engine, ...body }))),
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

/** What the saved files are called: after the spreadsheet the records came from, or `bulk`. */
const exportName = computed(() => (data.value?.sheet?.file ?? 'bulk').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-') || 'bulk')
const copied = ref('')

/** Saves every chart of the result, not only the page on screen, in the form asked for. */
function saveCharts(form: 'by-body' | 'by-record' | 'json' | 'jsonl') {
  const charts = data.value?.charts ?? []
  const name = `${exportName.value}-charts`
  if (form === 'by-body') downloadCsv(`${name}-by-body.csv`, chartsByBody(charts))
  if (form === 'by-record') downloadCsv(`${name}-by-record.csv`, chartsByRecord(charts))
  if (form === 'json') download(`${name}.json`, JSON.stringify(charts, null, 1), 'application/json')
  if (form === 'jsonl') download(`${name}.jsonl`, toJsonLines(charts), 'application/x-ndjson')
}

/** The most rows that are put on the clipboard: beyond this a paste stalls, and a file is the better way. */
const MAX_COPY_ROWS = 50_000
/** Rows a copy would hold: one for each record and body. */
const copyRows = computed(() => (data.value?.charts ?? []).reduce((rows, chart) => rows + chart.bodies.length, 0))

/** Puts every row on the clipboard, tab-separated, to paste into a spreadsheet. */
async function copyCharts() {
  if (copyRows.value > MAX_COPY_ROWS) {
    copied.value = `${copyRows.value.toLocaleString('en')} rows are too many to copy: download a CSV instead.`
    setTimeout(() => (copied.value = ''), 6000)
    return
  }
  const sheet = chartsByBody(data.value?.charts ?? [])
  copied.value = (await copyText(toTsv(sheet))) ? `Copied ${sheet.rows.length} rows: paste into a spreadsheet.` : 'The browser would not allow copying: download the CSV instead.'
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
</script>

<template>
  <section class="view-page view-bulk">
    <p class="view-subtitle subtitle">Charts and aspect searches over many records (POST), from JSON or a spreadsheet. Record dates are UTC unless an offset is given.</p>

    <div class="view-form box horizontal-form">
      <b-field label="Endpoint" label-position="on-border">
        <b-select size="is-small" v-model="form.kind">
          <option value="charts">Charts</option>
          <option value="pairs">Aspects: pairs</option>
          <option value="one-to-many">Aspects: one to many</option>
          <option value="many-to-many">Aspects: many to many</option>
        </b-select>
      </b-field>
      <BodySelect v-model="form.bodies" :label="isAspects ? 'Bodies (chart A)' : 'Bodies'" />
      <BodySelect v-if="isAspects" v-model="form.bodies2" label="Bodies (chart B, empty = same)" />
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
      <RunButton :loading="loading" @click="submit" />
    </div>

    <b-notification v-if="parseError.message" type="is-danger" :closable="false">{{ parseError.message }}</b-notification>

    <ResultPanel :data="data" :error="error" :loading="loading" :last-url="lastUrl">
      <template #default="{ data: res }">
        <p class="result-summary">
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
        </p>

        <div v-if="(res as BulkResult).charts?.length" class="bulk-export">
          <span class="bulk-export-label">All {{ (res as BulkResult).count }} charts:</span>
          <b-button size="is-small" icon-left="download" title="One row for each record and body, as in the table below" @click="saveCharts('by-body')">CSV, row per body</b-button>
          <b-button size="is-small" icon-left="download" title="One row for each record, with each body's values in its own columns: ma_lng, ma_lat…" @click="saveCharts('by-record')">CSV, row per record</b-button>
          <b-button size="is-small" icon-left="download" title="One object for each record, with its bodies nested" @click="saveCharts('json')">JSON</b-button>
          <b-button size="is-small" icon-left="download" title="The same, one record to a line" @click="saveCharts('jsonl')">JSONL</b-button>
          <b-button size="is-small" icon-left="content-copy" :title="`${copyRows.toLocaleString('en')} rows, tab-separated, to paste into Google Sheets, LibreOffice Calc or Excel`" :disabled="copyRows > MAX_COPY_ROWS" @click="copyCharts">Copy all as TSV</b-button>
          <span v-if="copyRows > MAX_COPY_ROWS" class="bulk-export-copied">{{ copyRows.toLocaleString('en') }} rows are too many to copy: download a CSV.</span>
          <span v-if="copied" class="bulk-export-copied">{{ copied }}</span>
        </div>

        <b-table v-if="(res as BulkResult).charts" :data="chartRows" striped narrowed paginated per-page="100" pagination-size="is-small">
          <b-table-column field="ref" label="Record" v-slot="props">{{ props.row.ref }}</b-table-column>
          <b-table-column field="when" label="Date (UTC)" v-slot="props"><UtcTime :value="props.row.when" mode="utc" /></b-table-column>
          <b-table-column field="key" label="Body" v-slot="props"><BodyKey :value="props.row.key" /></b-table-column>
          <b-table-column field="lng" label="Longitude" v-slot="props"><DegreeValue :value="props.row.lng" /></b-table-column>
          <b-table-column field="lat" label="Latitude" numeric v-slot="props">{{ round(props.row.lat) }}</b-table-column>
          <b-table-column field="lng_speed" label="Lng speed" numeric v-slot="props">{{ round(props.row.lng_speed) }}</b-table-column>
          <b-table-column field="dist" label="Distance" numeric v-slot="props">{{ round(props.row.dist, 6) }}</b-table-column>
          <b-table-column field="engine" label="Engine" v-slot="props">{{ props.row.engine }}</b-table-column>
        </b-table>

        <b-table v-else :data="matchRows" striped narrowed paginated per-page="100" pagination-size="is-small">
          <b-table-column field="ref_a" label="Record A" v-slot="props">{{ props.row.ref_a }}</b-table-column>
          <b-table-column field="a" label="Body A" v-slot="props"><BodyKey :value="props.row.a" /></b-table-column>
          <b-table-column field="lng_a" label="Longitude A" v-slot="props"><DegreeValue :value="props.row.lng_a" /></b-table-column>
          <b-table-column field="ref_b" label="Record B" v-slot="props">{{ props.row.ref_b }}</b-table-column>
          <b-table-column field="b" label="Body B" v-slot="props"><BodyKey :value="props.row.b" /></b-table-column>
          <b-table-column field="lng_b" label="Longitude B" v-slot="props"><DegreeValue :value="props.row.lng_b" /></b-table-column>
          <b-table-column field="aspect" label="Aspect" numeric v-slot="props">{{ round(props.row.aspect, 1) }}°</b-table-column>
          <b-table-column field="orb" label="Orb" numeric v-slot="props">{{ round(props.row.orb, 2) }}</b-table-column>
          <b-table-column field="divergence" label="Divergence" numeric v-slot="props">{{ round(props.row.divergence, 3) }}</b-table-column>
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
