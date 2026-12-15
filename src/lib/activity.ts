import { ref, shallowRef } from 'vue'

/** What the toast at the corner of the window tells: queries in flight, and passing notices. */

/** Queries the API is answering now. Answers that were kept are not queries. */
export const calculating = ref(0)

let count = 0
/**
 * Counts a calculation in or out. The count is kept apart because a query is sent while
 * RunButton follows all that the form's handler reads: reading `calculating` there would make
 * the count one of the form's settings, and mark the results out of date as they arrive.
 */
export function countCalculation(by: 1 | -1) {
  count += by
  calculating.value = count
}

/** A short message shown for a few seconds. */
export const notice = shallowRef('')
const NOTICE_MS = 6000
let timer: ReturnType<typeof setTimeout> | undefined

export function showNotice(text: string) {
  notice.value = text
  clearTimeout(timer)
  timer = setTimeout(() => (notice.value = ''), NOTICE_MS)
}
