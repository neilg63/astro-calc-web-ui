import type { BulkChart } from '../api/types'
import { julToIsoDateTime } from './julian-date'

/**
 * Bulk chart results as files and clipboard text, for working on elsewhere. Everything here
 * is made in the browser from the results already fetched: nothing more is asked of the API.
 */

type Cell = string | number | null | undefined
export interface Sheet {
  headers: string[]
  rows: Cell[][]
}

/** The values of a body, in the order they are written out; any others the API adds follow. */
const BODY_FIELDS = ['lng', 'lat', 'lng_speed', 'lat_speed', 'dist', 'dist_speed']

function snake(text: string): string {
  return text
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
}

/** A tag as one cell: a list is joined with bars, anything nested is written as JSON. */
function tagCell(value: unknown): Cell {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join('|')
  if (typeof value === 'object') return JSON.stringify(value)
  return value as string | number
}

/** What every row of a record has in common: who, when and where, then its tags. */
function shared(charts: BulkChart[]): { headers: string[]; of: (chart: BulkChart) => Cell[] } {
  const hasOffset = charts.some((c) => c.tzo !== undefined && c.tzo !== null)
  const tagKeys: string[] = []
  for (const chart of charts) {
    if (chart.tags && typeof chart.tags === 'object' && !Array.isArray(chart.tags)) {
      for (const key of Object.keys(chart.tags)) if (!tagKeys.includes(key)) tagKeys.push(key)
    }
  }
  const headers = ['ref', 'date_utc', 'jd', ...(hasOffset ? ['tzo'] : []), 'geo_lat', 'geo_lng', 'geo_alt', 'engine', ...tagKeys.map((k) => `tag_${snake(k)}`)]
  const of = (chart: BulkChart): Cell[] => {
    const tags = (chart.tags && typeof chart.tags === 'object' ? chart.tags : {}) as Record<string, unknown>
    return [
      chart.ref,
      // As the API used to write it: UTC, marked with a Z.
      julToIsoDateTime(chart.date.jd) ? `${julToIsoDateTime(chart.date.jd)}Z` : '',
      chart.date.jd,
      ...(hasOffset ? [chart.tzo ?? 0] : []),
      chart.geo.lat,
      chart.geo.lng,
      chart.geo.alt,
      chart.engine,
      ...tagKeys.map((k) => tagCell(tags[k])),
    ]
  }
  return { headers, of }
}

/** The body values present in the results, the usual ones first. */
function bodyFields(charts: BulkChart[]): string[] {
  const fields = [...BODY_FIELDS]
  for (const chart of charts) for (const body of chart.bodies) for (const key of Object.keys(body)) if (key !== 'key' && !fields.includes(key)) fields.push(key)
  return fields
}

/** One row for each record and body: the record's own columns, then `body` and its values. */
export function chartsByBody(charts: BulkChart[]): Sheet {
  const common = shared(charts)
  const fields = bodyFields(charts)
  const rows = charts.flatMap((chart) => {
    const own = common.of(chart)
    return chart.bodies.map((body) => [...own, body.key, ...fields.map((f) => (body as unknown as Record<string, Cell>)[f])])
  })
  return { headers: [...common.headers, 'body', ...fields], rows }
}

/**
 * One row for each record: its own columns once, then every body's values side by side,
 * each headed by the body's key and the value's name: `ma_lng`, `ma_lat`, `ma_lng_speed`.
 */
export function chartsByRecord(charts: BulkChart[]): Sheet {
  const common = shared(charts)
  const fields = bodyFields(charts)
  const keys = bodyKeys(charts)
  const rows = charts.map((chart) => {
    const byKey = new Map(chart.bodies.map((body) => [body.key, body as unknown as Record<string, Cell>]))
    return [...common.of(chart), ...keys.flatMap((key) => fields.map((f) => byKey.get(key)?.[f] ?? ''))]
  })
  return { headers: [...common.headers, ...keys.flatMap((key) => fields.map((f) => `${snake(key)}_${f}`))], rows }
}

/** The body keys of the results, in the order they first appear. */
export function bodyKeys(charts: BulkChart[]): string[] {
  const keys: string[] = []
  for (const chart of charts) for (const body of chart.bodies) if (!keys.includes(body.key)) keys.push(body.key)
  return keys
}

/** One row for each record with only each body's longitude: `su_lng`, `mo_lng`… */
export function chartsLongitudes(charts: BulkChart[]): Sheet {
  const common = shared(charts)
  const keys = bodyKeys(charts)
  const rows = charts.map((chart) => {
    const byKey = new Map(chart.bodies.map((body) => [body.key, body.lng]))
    return [...common.of(chart), ...keys.map((key) => byKey.get(key) ?? '')]
  })
  return { headers: [...common.headers, ...keys.map((key) => `${snake(key)}_lng`)], rows }
}

/** How the charts are laid out, on screen and in what is saved or copied. */
export type ChartListing = 'by_body' | 'by_record' | 'by_record_lng'

/** The charts as a table in the listing asked for. */
export function chartsSheet(charts: BulkChart[], listing: ChartListing): Sheet {
  if (listing === 'by_record') return chartsByRecord(charts)
  if (listing === 'by_record_lng') return chartsLongitudes(charts)
  return chartsByBody(charts)
}

/**
 * The charts as JSON items in the listing asked for. Per body: one flat object for each record
 * and body, keyed as the CSV columns are. Per record: the records as the API gave them, bodies
 * nested. Longitudes only: each record with `lng`, an object of longitudes by body key.
 */
export function chartsItems(charts: BulkChart[], listing: ChartListing): unknown[] {
  if (listing === 'by_record') return charts
  if (listing === 'by_record_lng') {
    return charts.map(({ bodies, ...record }) => ({ ...record, lng: Object.fromEntries(bodies.map((body) => [body.key, body.lng])) }))
  }
  const sheet = chartsByBody(charts)
  return sheet.rows.map((row) => Object.fromEntries(sheet.headers.map((header, i) => [header, row[i] ?? null])))
}

/** Comma-separated text: a cell is quoted where it holds a comma, a quote or a line break. */
export function toCsv(sheet: Sheet): string {
  const cell = (value: Cell) => {
    const text = value === null || value === undefined ? '' : String(value)
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  return [sheet.headers, ...sheet.rows].map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
}

/** Tab-separated text for pasting into a spreadsheet: tabs and line breaks within a cell become spaces. */
export function toTsv(sheet: Sheet): string {
  const cell = (value: Cell) => (value === null || value === undefined ? '' : String(value).replace(/[\t\r\n]+/g, ' '))
  return [sheet.headers, ...sheet.rows].map((row) => row.map(cell).join('\t')).join('\n')
}

/**
 * Puts text on the clipboard. The clipboard API needs a secure page (https or localhost)
 * and the browser's leave; where it is missing or refuses, the older way is tried: the text
 * is selected in a box off the screen and copied from there. False if neither works.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Fall through to the older way.
  }
  const box = document.createElement('textarea')
  box.value = text
  box.setAttribute('readonly', '')
  box.style.cssText = 'position:fixed;left:-9999px;top:0'
  document.body.appendChild(box)
  box.select()
  let done = false
  try {
    done = document.execCommand('copy')
  } catch {
    done = false
  }
  box.remove()
  return done
}

/** One JSON object to a line. */
export function toJsonLines(items: unknown[]): string {
  return items.map((item) => JSON.stringify(item)).join('\n') + '\n'
}

/** Hands the text to the browser as a file to save. */
export function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  // The click has taken the address by now; it is freed once the save has begun.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** A CSV file, marked as UTF-8 so that a spreadsheet opens accented names as written. */
export function downloadCsv(filename: string, sheet: Sheet) {
  download(filename, `﻿${toCsv(sheet)}`, 'text/csv;charset=utf-8')
}
