import { computed, type ComputedRef } from 'vue'
import { usePreferencesStore } from '../stores/preferences'

/** Rows on a page of a result table, until the setting is changed. */
export const DEFAULT_PER_PAGE = 120

/** The sizes offered in the setting; 366 is a year of daily rows, leap years included. Any whole number can be typed instead. */
export const PER_PAGE_OPTIONS = [30, 60, 120, 240, 366]

/** A stored value made safe to use: a whole number of at least 1, or the default. */
export function validPerPage(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 ? Math.floor(value) : DEFAULT_PER_PAGE
}

/**
 * The rows-per-page setting, for a result table:
 * `<b-table :paginated="rows.length > perPage" :per-page="perPage">`.
 * A table of no more rows than this shows no pagination controls.
 */
export function usePerPage(): ComputedRef<number> {
  const prefs = usePreferencesStore()
  return computed(() => validPerPage(prefs.perPage))
}
