import { ref } from 'vue'
import { cleanParams, createApiClient, extractErrorMessage } from './client'
import { usePreferencesStore } from '../stores/preferences'
import { countCalculation } from '../lib/activity'

export interface RunOptions {
  /** Overrides the path given to `useEndpoint`, for views that switch between endpoints. */
  path?: string
  /** A JSON body: when given, the request is a POST. */
  body?: unknown
}

/**
 * How a query is answered. Every answer is kept under a key that names the endpoint and the
 * parameters of the query (the API base, the path, every parameter in alphabetical order
 * and, for a POST, its body), and the API is asked only when nothing is kept under that key:
 * the same question has the same answer. The answer to a query that names no moment is for
 * "now", and is kept for a minute.
 *
 * - `fresh`: show the kept answer to this very query, or ask the API. The Calculate button.
 * - `kept`: the same. Moving between the tabs of a page.
 * - `preload`: show the kept answer; failing that, ask again if this very query was answered
 *   earlier in the browser tab's session, as after a reload of the page; otherwise do
 *   nothing. A page opening, with automatic recalculation off.
 * - `auto`: as `fresh`, but a query with something missing (see `NEEDED`) is not sent. A
 *   page that calculates by itself.
 */
export type RunMode = 'fresh' | 'kept' | 'preload' | 'auto'

/** Endpoints that only list what the API has: nothing is calculated for them. */
const LISTS = ['/', '/bodies', '/stars']

/** Parameters that are either not given (undefined) or must have a value: an empty one was left blank in the form. */
const NEEDED = ['dt', 'jd', 'loc', 'bodies', 'hsys', 'h_dt', 'h_jd', 'h_loc']

function isIncomplete(params: Record<string, unknown>): boolean {
  return NEEDED.some((name) => {
    const value = params[name]
    if (value === undefined) return false
    if (typeof value === 'number') return !Number.isFinite(value)
    return value === null || value === '' || (Array.isArray(value) && value.length === 0)
  })
}

/** The mode of the queries sent while `withRunMode` runs its function. */
let runMode: RunMode = 'fresh'
/** Whether a query sent in that time showed a kept answer or went to the API. */
let answered = false

/**
 * Runs a function that sends queries, in the mode given: the queries must be sent before it
 * returns. Says whether any of them showed a kept answer or went to the API, which is to say
 * whether there are, or will be, results on the page.
 */
export function withRunMode(mode: RunMode, send: () => void): boolean {
  const before = runMode
  runMode = mode
  answered = false
  try {
    send()
  } finally {
    runMode = before
  }
  return answered
}

/** Answers kept, by key, oldest first. They last until the page is reloaded. */
const kept = new Map<string, { data: unknown; at: number }>()
const KEPT_MAX = 60
/** The longest body of a POST, in characters of JSON, whose answer is kept. */
const KEPT_BODY_MAX = 200_000

/** The key an answer is kept under: the address with its parameters in order, then the body of a POST. */
function keyOf(base: string, path: string, query: Record<string, string>, body: unknown): string | null {
  const params = new URLSearchParams(Object.entries(query).sort(([a], [b]) => a.localeCompare(b))).toString()
  if (body === undefined) return `${base}${path}?${params}`
  // An uploaded file has no text to tell it from another: its answer is not kept.
  if (typeof FormData === 'function' && body instanceof FormData) return null
  let text: string | undefined
  try {
    text = JSON.stringify(body)
  } catch {
    // A body that is not plain data has no key.
  }
  return text === undefined || text.length > KEPT_BODY_MAX ? null : `POST ${base}${path}?${params}\n${text}`
}
/** How long the answer to a query that names no moment is kept: it is for "now", which moves on. */
const NOW_MAX_AGE_MS = 60_000

/**
 * The addresses of the kept answers, in the browser tab's session storage. The answers
 * themselves are lost when the page is reloaded; the addresses are not, so that a page can
 * ask again for what it was showing.
 */
const ASKED_KEY = 'astro-calc-web-ui.kept-queries.v1'

function askedBefore(): string[] {
  try {
    const list = JSON.parse(sessionStorage.getItem(ASKED_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((u) => typeof u === 'string') : []
  } catch {
    return []
  }
}

function rememberAsked(url: string) {
  try {
    sessionStorage.setItem(ASKED_KEY, JSON.stringify([...askedBefore().filter((u) => u !== url), url].slice(-KEPT_MAX)))
  } catch {
    // Without session storage a reload simply starts empty.
  }
}

/** Runs a GET (or a POST, when a body is given) against the configured API base, exposing loading/error/data state. */
export function useEndpoint<T = unknown>(path: string) {
  const data = ref<T | null>(null)
  const error = ref<string | null>(null)
  const loading = ref(false)
  const lastUrl = ref<string>('')

  /** The request in flight, if any: a newer one cancels it, so only the latest answer is shown. */
  let pending: AbortController | undefined

  async function run(params: Record<string, unknown>, options: RunOptions = {}) {
    const prefs = usePreferencesStore()
    const client = createApiClient(prefs.apiBase)
    const query = cleanParams(params)
    const target = options.path ?? path
    const url = `${prefs.apiBase}${target}?${new URLSearchParams(query).toString()}`
    const mode = runMode
    if (mode === 'auto' && isIncomplete(params)) return
    const key = keyOf(prefs.apiBase, target, query, options.body)
    // A page that opens asks again only for a GET it showed before.
    const keepable = options.body === undefined
    if (key !== null) {
      const hit = kept.get(key)
      const maxAge = options.body !== undefined || 'dt' in query || 'jd' in query ? Infinity : NOW_MAX_AGE_MS
      if (hit && Date.now() - hit.at <= maxAge) {
        // Whatever is in flight would overwrite this answer when it lands.
        pending?.abort()
        pending = undefined
        loading.value = false
        error.value = null
        data.value = hit.data as T
        lastUrl.value = url
        // Lately used answers are the last to be dropped.
        kept.delete(key)
        kept.set(key, hit)
        answered = true
        return
      }
    }
    if (mode === 'preload' && (!keepable || !askedBefore().includes(url))) return
    answered = true
    pending?.abort()
    const request = new AbortController()
    pending = request
    const signal = request.signal
    loading.value = true
    error.value = null
    const calculates = !LISTS.includes(target)
    if (calculates) countCalculation(1)
    try {
      const res =
        options.body === undefined
          ? await client.get(target, { params: query, signal })
          : await client.post(target, options.body, { params: query, signal })
      if (pending !== request) return
      data.value = res.data as T
      lastUrl.value = url
      if (key !== null) {
        kept.delete(key)
        kept.set(key, { data: res.data, at: Date.now() })
        if (kept.size > KEPT_MAX) kept.delete(kept.keys().next().value as string)
      }
      if (keepable) rememberAsked(url)
    } catch (err) {
      // A cancelled request was replaced by a newer one, which owns the state from here.
      if (pending !== request) return
      error.value = extractErrorMessage(err)
      data.value = null
    } finally {
      if (calculates) countCalculation(-1)
      if (pending === request) {
        pending = undefined
        loading.value = false
      }
    }
  }

  return { data, error, loading, lastUrl, run }
}
