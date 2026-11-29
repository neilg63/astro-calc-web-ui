<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { createApiClient, extractErrorMessage } from '../api/client'
import { usePreferencesStore } from '../stores/preferences'
import UtcTime from './UtcTime.vue'
import { round } from '../lib/format'
import type { SheetDateFormat, SheetMapping, SheetPreview, SheetRecord, SheetTimeFormat } from '../api/types'

/**
 * A spreadsheet as the records of a bulk request. Choosing a file asks the API for a
 * preview: the sheet's columns and first rows, and the field each column looks to hold,
 * guessed from its name. Each column has one menu of the request's fields to correct that,
 * and the result is checked against the first rows before the request is run. `formData()` gives the parent the file and mapping to post.
 */
const props = defineProps<{ kind: 'charts' | 'pairs' | 'one-to-many' | 'many-to-many' }>()

const prefs = usePreferencesStore()

/** The fields of a record a column can feed, in the order the menu lists them. */
const FIELDS: [string, string][] = [
  ['ref', 'Name / reference'],
  ['dt', 'Date and time'],
  ['date', 'Date'],
  ['time', 'Time'],
  ['jd', 'Julian Day (UT)'],
  ['offset', 'UTC offset (hours)'],
  ['offset_min', 'UTC offset (minutes)'],
  ['tzo', 'UTC offset (seconds)'],
  ['lat', 'Latitude'],
  ['lng', 'Longitude'],
  ['latlng', 'Latitude, longitude'],
  ['alt', 'Altitude (m)'],
  ['tag', 'Tag'],
  ['taglist', 'Tag (comma-separated list)'],
]

const file = ref<File | null>(null)
const options = reactive({ sheet: '', headerRow: 1, sourceRow: '', offset: '+00:00' })
/** What each column feeds: `ref`, `a.dt`, `b.tag`…, or nothing for a column that is not used. */
const targets = reactive<Record<string, string>>({})
/** The tag a column becomes, where it feeds a tag. */
const tagNames = reactive<Record<string, string>>({})
/** How a date or time column is written: `dmy`, `mdy` or `ymd` for dates, `clock` or `decimal` for times. */
const formats = reactive<Record<string, string>>({})
const preview = ref<SheetPreview | null>(null)
const loading = ref(false)
const error = ref('')

const roles = computed(() => (props.kind === 'pairs' ? ['a', 'b'] : ['record']))
const columns = computed(() => preview.value?.columns.map((c) => c.key) ?? [])
const prefix = (role: string) => (role === 'record' ? '' : `${role}.`)
const roleLabel = (role: string) => (role === 'a' ? 'Record A' : role === 'b' ? 'Record B' : 'Record')

/** A column's name without what marks it as one record's: `partner_a_gender` is `gender`. */
function plainName(column: string): string {
  return column.replace(/^(person|partner|chart|p)?_?(a|b|1|2)_/, '').replace(/_(a|b|1|2)$/, '') || column
}

/** Fills the menus from the fields the API says each column feeds: `a.ref`, `a.tags.gender[]`. */
function adopt(found: SheetPreview) {
  for (const key of Object.keys(targets)) delete targets[key]
  for (const key of Object.keys(formats)) delete formats[key]
  for (const { key, target } of found.columns) {
    const tag = target?.match(/^((?:a|b)\.)?tags\.(.+?)(\[\])?$/)
    targets[key] = tag ? `${tag[1] ?? ''}${tag[3] ? 'taglist' : 'tag'}` : (target ?? '')
    tagNames[key] = tag ? tag[2] : plainName(key)
  }
}

/** A field has one column: choosing it for another frees it from the first. Tags may be many. */
function choose(column: string, target: string) {
  targets[column] = target
  formats[column] = ''
  if (!target || /tag(list)?$/.test(target)) return
  for (const other of columns.value) if (other !== column && targets[other] === target) targets[other] = ''
  // A date or time column is read again, so that the way it is written can be shown.
  if (/(^|\.)(dt|date|time)$/.test(target)) void load(true)
}

/** The record and field a column feeds: `a.date` is record `a`, field `date`. */
function fieldOf(column: string): { role: string; field: string } {
  const target = targets[column] ?? ''
  const parts = target.match(/^(a|b)\.(.+)$/)
  return parts ? { role: parts[1], field: parts[2] } : { role: 'record', field: target }
}

/** How the API found a date (or date and time) column to be written, once it has read it as one. */
function dateFormat(column: string): SheetDateFormat | null {
  const { role, field } = fieldOf(column)
  const found = preview.value?.formats?.[role]?.date
  return (field === 'date' || field === 'dt') && found?.column === column ? found : null
}

/** The same for a time column. */
function timeFormat(column: string): SheetTimeFormat | null {
  const { role, field } = fieldOf(column)
  const found = preview.value?.formats?.[role]?.time
  return field === 'time' && found?.column === column ? found : null
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A menu entry for a date order: the pattern, and what the column's first date means read that way. */
function dateOption(found: SheetDateFormat, order: 'dmy' | 'mdy' | 'ymd'): string {
  const separator = found.separator ?? '/'
  const pattern = { dmy: ['d', 'm', 'Y'], mdy: ['m', 'd', 'Y'], ymd: ['Y', 'm', 'd'] }[order].join(separator)
  const written = (found.example ?? '').split(separator)
  const parts = written.map(Number)
  const [day, month, year] = order === 'dmy' ? parts : order === 'mdy' ? [parts[1], parts[0], parts[2]] : [parts[2], parts[1], parts[0]]
  // A year is written with three digits or more, wherever it stands.
  const yearText = (order === 'ymd' ? written[0] : written[2]) ?? ''
  const valid = parts.length === 3 && MONTHS[month - 1] && day >= 1 && day <= 31 && yearText.replace('-', '').length >= 3
  const note = found.order === order ? (found.settled ? ' · as found' : ' · a guess') : ''
  return `${pattern}: ${found.example} = ${valid ? `${day} ${MONTHS[month - 1]} ${year}` : 'not a date'}${note}`
}

/** A menu entry for a time held as a number: what the column's first time means read that way. */
function timeOption(found: SheetTimeFormat, format: 'clock' | 'decimal'): string {
  const value = Number(found.example)
  const pad = (n: number) => String(n).padStart(2, '0')
  if (format === 'clock') return `Hours.minutes: ${found.example} = ${Math.floor(value)}:${pad(Math.round((value - Math.floor(value)) * 100))}`
  const seconds = Math.round(value * 3600)
  return `Decimal hours: ${found.example} = ${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}`
}

/** Sets each date and time column to the format found for it, where none has been chosen. */
function adoptFormats() {
  for (const column of columns.value) {
    if (formats[column]) continue
    const date = dateFormat(column)
    if (date) formats[column] = date.order
    if (timeFormat(column)?.numeric) formats[column] = 'clock'
  }
}

/** The records of a row whose times have no offset column: those times are taken as UTC. */
const utcRoles = computed(() => {
  const fields = columns.value.map(fieldOf)
  return roles.value.filter((role) => {
    const own = fields.filter((f) => f.role === role).map((f) => f.field)
    return own.some((f) => ['dt', 'date', 'time'].includes(f)) && !own.some((f) => ['offset', 'offset_min', 'tzo'].includes(f))
  })
})

/**
 * The offset typed for the whole sheet, in seconds: `+05:30`, `-3`, `5.5` (hours) or
 * `-00:25:21`. Nothing typed is UTC; null where it cannot be read.
 */
const sheetOffset = computed<number | null>(() => {
  const text = options.offset.trim()
  if (text === '' || /^(z|utc)$/i.test(text)) return 0
  const clock = text.match(/^([+-])?(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?$/)
  const sign = text.startsWith('-') ? -1 : 1
  const seconds = clock ? Number(clock[2]) * 3600 + Number(clock[3] ?? 0) * 60 + Number(clock[4] ?? 0) : /^[+-]?\d+(\.\d+)?$/.test(text) ? Math.abs(Number(text)) * 3600 : NaN
  return Number.isFinite(seconds) && seconds <= 86_400 ? sign * Math.round(seconds) : null
})

/**
 * Whether the mapped dates and times are written the way people write local times: a day or
 * month first, a dot in the time, a twelve-hour clock. Strict ISO values are likelier UTC.
 */
const looksLocal = computed(() =>
  utcRoles.value.some((role) => {
    const found = preview.value?.formats?.[role]
    return (found?.date && found.date.order !== 'ymd') || (found?.time && /\.|am\/pm/.test(found.time.pattern))
  }),
)

/** How the mapped dates and times are written, in a few words: `d/m/Y, H.M`. */
const writtenAs = computed(() => {
  const found = preview.value?.formats?.[utcRoles.value[0] ?? '']
  return [found?.date?.pattern, found?.time?.pattern].filter(Boolean).join(', ')
})

/** An offset from UTC in seconds as `+hh:mm`, with the seconds where there are any: `+05:30`, `-00:25:21`. */
function offsetClock(seconds: number): string {
  const total = Math.abs(Math.round(seconds))
  const pad = (n: number) => String(n).padStart(2, '0')
  const clock = `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}${total % 60 ? `:${pad(total % 60)}` : ''}`
  return `${seconds < 0 ? '-' : '+'}${clock}`
}

/** The mapping as the API takes it, column to field: `{ partner_a_gender: 'a.tags.gender' }`. */
function mappingOf(withFields: boolean): SheetMapping {
  const mapping: SheetMapping = {}
  if (options.sheet) mapping.sheet = options.sheet
  if (options.headerRow > 1) mapping.header_row = options.headerRow
  if (props.kind === 'one-to-many' && Number(options.sourceRow) > 0) mapping.source_row = Number(options.sourceRow)
  // The API takes the sheet's offset in seconds.
  if (sheetOffset.value) mapping.tzo = sheetOffset.value
  if (!withFields) return mapping
  mapping.columns = {}
  for (const column of columns.value) {
    const target = targets[column]
    if (!target) continue
    const tag = target.match(/^((?:a|b)\.)?(tag|taglist)$/)
    const name = (tagNames[column] || plainName(column)).trim()
    // A format goes only where it differs from what the sheet itself shows: the API finds
    // that one for itself, and a plain field is all an older API understands.
    const chosen = formats[column] ?? ''
    const format = chosen === 'clock' || chosen === dateFormat(column)?.order ? '' : chosen
    if (tag) mapping.columns[column] = `${tag[1] ?? ''}tags.${name}${tag[2] === 'taglist' ? '[]' : ''}`
    else mapping.columns[column] = format ? { field: target, format } : target
  }
  return mapping
}

/**
 * Asks the API to read the file. A fresh read (a new file, sheet, header row or kind of
 * request) lets the API guess the columns; a check sends the choices made here and leaves
 * them as they are.
 */
async function load(check: boolean) {
  if (!file.value) return
  const form = new FormData()
  form.append('file', file.value, file.value.name)
  form.append('mapping', JSON.stringify(mappingOf(check)))
  loading.value = true
  error.value = ''
  try {
    const res = await createApiClient(prefs.apiBase).post('/bulk/sheet/preview', form, { params: { target: props.kind } })
    preview.value = res.data as SheetPreview
    if (!check) adopt(preview.value)
    adoptFormats()
  } catch (err) {
    error.value = extractErrorMessage(err)
    preview.value = null
  } finally {
    loading.value = false
  }
}

function pick(event: Event) {
  const input = event.target as HTMLInputElement
  file.value = input.files?.[0] ?? null
  options.sheet = ''
  options.headerRow = 1
  // A new file's times start as UTC: the last file's offset says nothing of them.
  options.offset = '+00:00'
  preview.value = null
  void load(false)
}

watch(() => props.kind, () => void load(false))

/** The first rows as the records the mapping makes of them, one line per record. */
const sampleRecords = computed(() =>
  (preview.value?.items ?? []).flatMap(({ row, item }) => {
    const records: [string, SheetRecord][] = props.kind === 'pairs' ? [['A', (item as { a: SheetRecord }).a], ['B', (item as { b: SheetRecord }).b]] : [['', item as SheetRecord]]
    return records.map(([role, record]) => ({ row, role, ...record, tagText: record.tags ? Object.entries(record.tags).map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(' | ')}]` : v}`).join(', ') : '' }))
  }),
)

const previewRows = computed(() => (preview.value?.rows ?? []).map((r) => ({ __row: r.row, ...r.values })))

function cellText(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

/** The file and mapping to post, or nothing until a file has been read. */
function formData(): FormData | null {
  if (!file.value || !preview.value) return null
  const form = new FormData()
  form.append('file', file.value, file.value.name)
  form.append('mapping', JSON.stringify(mappingOf(true)))
  return form
}

defineExpose({ formData })
</script>

<template>
  <div class="sheet-source">
    <div class="sheet-source-options">
      <div class="sheet-source-file file is-small has-name">
        <label class="file-label">
          <input class="file-input" type="file" accept=".xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.tsv" @change="pick" />
          <span class="file-cta"><span class="file-label">Choose a spreadsheet…</span></span>
          <span class="file-name">{{ file?.name ?? 'xlsx, ods, csv, tsv' }}</span>
        </label>
      </div>
      <template v-if="preview">
        <b-field v-if="preview.sheets.length > 1" class="sheet-source-sheet" label="Sheet" label-position="on-border">
          <b-select size="is-small" v-model="options.sheet" @update:model-value="load(false)">
            <option value="">{{ preview.sheets[0] }}</option>
            <option v-for="name in preview.sheets.slice(1)" :key="name" :value="name">{{ name }}</option>
          </b-select>
        </b-field>
        <b-field class="sheet-source-header-row" label="Header row" label-position="on-border">
          <b-numberinput size="is-small" v-model="options.headerRow" :min="1" :controls="false" @update:model-value="load(false)" />
        </b-field>
        <b-field v-if="kind === 'one-to-many'" class="sheet-source-source-row" label="Source row (empty = first)" label-position="on-border">
          <b-input size="is-small" v-model="options.sourceRow" type="number" min="1" />
        </b-field>
      </template>
    </div>

    <b-notification v-if="error" type="is-danger" :closable="false">{{ error }}</b-notification>
    <p v-if="loading" class="sheet-source-loading has-text-grey">Reading the spreadsheet…</p>

    <template v-if="preview">
      <p class="sheet-source-caption">
        First {{ preview.rows.length }} rows of {{ preview.file.name }} (headers on row {{ preview.header_row }}). Choose what each column holds:
      </p>
      <div class="sheet-source-preview">
        <b-table :data="previewRows" striped narrowed>
          <b-table-column field="__row" label="Row" numeric v-slot="p">{{ p.row.__row }}</b-table-column>
          <b-table-column v-for="key in columns" :key="key" :field="key" :label="key">
            <template #header>
              <div class="sheet-column" :class="{ 'is-mapped': targets[key] }">
                <span class="sheet-column-key">{{ key }}</span>
                <span class="sheet-column-target select is-small">
                  <select :value="targets[key]" :aria-label="`What ${key} holds`" @change="choose(key, ($event.target as HTMLSelectElement).value)">
                    <option value="">(not used)</option>
                    <template v-if="roles.length > 1">
                      <optgroup v-for="role in roles" :key="role" :label="roleLabel(role)">
                        <option v-for="[field, label] in FIELDS" :key="field" :value="`${prefix(role)}${field}`">{{ role.toUpperCase() }}: {{ label }}</option>
                      </optgroup>
                    </template>
                    <template v-else>
                      <option v-for="[field, label] in FIELDS" :key="field" :value="field">{{ label }}</option>
                    </template>
                  </select>
                </span>
                <template v-if="dateFormat(key)">
                  <span class="sheet-column-format select is-small">
                    <select v-model="formats[key]" :aria-label="`How the dates in ${key} are written`" @change="load(true)">
                      <option value="dmy">{{ dateOption(dateFormat(key)!, 'dmy') }}</option>
                      <option value="mdy">{{ dateOption(dateFormat(key)!, 'mdy') }}</option>
                      <option value="ymd">{{ dateOption(dateFormat(key)!, 'ymd') }}</option>
                    </select>
                  </span>
                </template>
                <template v-if="timeFormat(key)">
                  <span v-if="timeFormat(key)!.numeric" class="sheet-column-format select is-small">
                    <select v-model="formats[key]" :aria-label="`How the times in ${key} are written`" @change="load(true)">
                      <option value="clock">{{ timeOption(timeFormat(key)!, 'clock') }}</option>
                      <option value="decimal">{{ timeOption(timeFormat(key)!, 'decimal') }}</option>
                    </select>
                  </span>
                  <span v-else class="sheet-column-format-note">{{ timeFormat(key)!.pattern }}, e.g. {{ timeFormat(key)!.example }}</span>
                </template>
                <input
                  v-if="/tag(list)?$/.test(targets[key] ?? '')"
                  class="sheet-column-tag input is-small"
                  v-model="tagNames[key]"
                  :aria-label="`Tag name for ${key}`"
                  placeholder="tag name"
                />
              </div>
            </template>
            <template #default="p">{{ cellText(p.row[key]) }}</template>
          </b-table-column>
        </b-table>
      </div>

      <div class="sheet-source-check">
        <b-button size="is-small" :loading="loading" @click="load(true)">Check the mapping</b-button>
        <span v-if="preview.suggested" class="sheet-source-note has-text-grey">The choices above were guessed from the column names.</span>
      </div>

      <b-notification v-if="preview.problems.length" class="sheet-source-problems" type="is-warning" :closable="false">
        <p>The mapping does not fit the sheet yet:</p>
        <ul>
          <li v-for="problem in preview.problems" :key="problem">{{ problem }}</li>
        </ul>
      </b-notification>

      <template v-else>
        <p class="sheet-source-caption">
          The first rows as records ({{ preview.items.length }} read<template v-if="preview.blank">, {{ preview.blank }} blank</template
          ><template v-if="preview.errors.length">, {{ preview.errors.length }} with errors</template>)
        </p>
        <div class="sheet-source-zone" :class="{ 'is-local-looking': utcRoles.length && looksLocal && sheetOffset === 0 }">
          <template v-if="utcRoles.length">
            <span class="sheet-source-zone-text">
              <template v-if="roles.length > 1 && utcRoles.length < roles.length">{{ utcRoles.map(roleLabel).join(', ') }}: no</template
              ><template v-else>No</template> column gives an offset from UTC, so one offset applies to every time:
            </span>
            <input
              class="sheet-source-zone-offset input is-small"
              :class="{ 'is-danger': sheetOffset === null }"
              v-model="options.offset"
              aria-label="Offset from UTC for every time in the sheet"
              placeholder="+00:00"
              title="The offset the sheet's times were written in: +05:30, -3, or 5.5 hours. +00:00 is UTC."
              @change="sheetOffset !== null && load(true)"
            />
            <strong v-if="sheetOffset === null" class="sheet-source-zone-result">not an offset: write it as +05:30</strong>
            <strong v-else-if="sheetOffset === 0" class="sheet-source-zone-result">all times are considered UTC.</strong>
            <strong v-else class="sheet-source-zone-result">all times are local at {{ offsetClock(sheetOffset) }} ({{ sheetOffset }} s) and are converted to UTC.</strong>
            <span v-if="looksLocal && sheetOffset === 0" class="sheet-source-zone-hint">
              They are written in a local style ({{ writtenAs }}), so they may well be local times: set the offset if so.
            </span>
          </template>
          <span v-else class="sheet-source-zone-text">Each time takes its offset from the mapped column; a row with none there is UTC.</span>
        </div>
        <b-table class="sheet-source-records jd-table" :data="sampleRecords" striped narrowed>
          <b-table-column field="row" label="Row" numeric v-slot="p">{{ p.row.row }}</b-table-column>
          <b-table-column v-if="kind === 'pairs'" field="role" label="" v-slot="p">{{ p.row.role }}</b-table-column>
          <b-table-column field="ref" label="Reference" v-slot="p">{{ p.row.ref }}</b-table-column>
          <b-table-column field="jd" label="Date (UTC)" v-slot="p"><UtcTime :value="p.row.jd" mode="utc" /></b-table-column>
          <b-table-column field="tzo" label="Offset" numeric v-slot="p">
            <b-tooltip class="sheet-record-offset" :label="`${p.row.tzo ?? 0} seconds from UTC`" position="is-left">{{ offsetClock(p.row.tzo ?? 0) }}</b-tooltip>
          </b-table-column>
          <b-table-column field="lat" label="Latitude" numeric v-slot="p">{{ round(p.row.lat, 4) }}</b-table-column>
          <b-table-column field="lng" label="Longitude" numeric v-slot="p">{{ round(p.row.lng, 4) }}</b-table-column>
          <b-table-column field="tagText" label="Tags" v-slot="p">{{ p.row.tagText }}</b-table-column>
        </b-table>
        <b-table v-if="preview.errors.length" class="sheet-source-errors" :data="preview.errors" striped narrowed>
          <b-table-column field="row" label="Row" numeric v-slot="p">{{ p.row.row }}</b-table-column>
          <b-table-column field="error" label="Error" v-slot="p">{{ p.row.error }}</b-table-column>
        </b-table>
      </template>
    </template>
  </div>
</template>
