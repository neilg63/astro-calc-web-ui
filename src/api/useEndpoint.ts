import { ref } from 'vue'
import { cleanParams, createApiClient, extractErrorMessage } from './client'
import { usePreferencesStore } from '../stores/preferences'

export interface RunOptions {
  /** Overrides the path given to `useEndpoint`, for views that switch between endpoints. */
  path?: string
  /** A JSON body: when given, the request is a POST. */
  body?: unknown
}

/**
 * How a query is answered. Every answer to a GET is kept under the query's full address
 * (the API base, the path and every parameter), so a page can show again what it showed
 * before for the same criteria.
 *
 * - `fresh`: ask the API, whatever is kept. The Calculate button.
 * - `kept`: show the kept answer to this very query, and ask only if there is none. Moving
 *   between the tabs of a page.
 * - `preload`: show the kept answer; failing that, ask again if this very query was answered
 *   earlier in the browser tab's session, as after a reload of the page; otherwise do
 *   nothing. A page opening.
 */
export type RunMode = 'fresh' | 'kept' | 'preload'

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

/** Answers kept, by full address, oldest first. They last until the page is reloaded. */
const kept = new Map<string, { data: unknown; at: number }>()
const KEPT_MAX = 30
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
    const keepable = options.body === undefined
    if (mode !== 'fresh') {
      if (keepable) {
        const hit = kept.get(url)
        const maxAge = 'dt' in query || 'jd' in query ? Infinity : NOW_MAX_AGE_MS
        if (hit && Date.now() - hit.at <= maxAge) {
          // Whatever is in flight would overwrite this answer when it lands.
          pending?.abort()
          pending = undefined
          loading.value = false
          error.value = null
          data.value = hit.data as T
          lastUrl.value = url
          answered = true
          return
        }
      }
      if (mode === 'preload' && (!keepable || !askedBefore().includes(url))) return
    }
    answered = true
    pending?.abort()
    const request = new AbortController()
    pending = request
    const signal = request.signal
    loading.value = true
    error.value = null
    try {
      const res =
        options.body === undefined
          ? await client.get(target, { params: query, signal })
          : await client.post(target, options.body, { params: query, signal })
      if (pending !== request) return
      data.value = res.data as T
      lastUrl.value = url
      if (keepable) {
        kept.delete(url)
        kept.set(url, { data: res.data, at: Date.now() })
        if (kept.size > KEPT_MAX) kept.delete(kept.keys().next().value as string)
        rememberAsked(url)
      }
    } catch (err) {
      // A cancelled request was replaced by a newer one, which owns the state from here.
      if (pending !== request) return
      error.value = extractErrorMessage(err)
      data.value = null
    } finally {
      if (pending === request) {
        pending = undefined
        loading.value = false
      }
    }
  }

  return { data, error, loading, lastUrl, run }
}
