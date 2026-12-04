<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { usePreferencesStore } from '../stores/preferences'
import { DEFAULT_PER_PAGE, PER_PAGE_OPTIONS, validPerPage } from '../lib/paging'

/**
 * The rows-per-page setting: one of the usual sizes, or a whole number typed after choosing
 * Custom. It writes straight to the preferences, so every result table follows it.
 */
defineProps<{ horizontal?: boolean }>()

const { perPage } = storeToRefs(usePreferencesStore())

/** Custom stays chosen while its box is in use, even when the number typed is one of the usual sizes. */
const custom = ref(!PER_PAGE_OPTIONS.includes(validPerPage(perPage.value)))

const choice = computed<number | 'custom'>({
  get: () => (custom.value ? 'custom' : validPerPage(perPage.value)),
  set: (value) => {
    custom.value = value === 'custom'
    if (value !== 'custom') perPage.value = value
  },
})

/** The custom box: a cleared or invalid entry leaves the setting as it was. */
const typed = computed<number | null>({
  get: () => validPerPage(perPage.value),
  set: (value) => {
    if (typeof value === 'number' && value >= 1) perPage.value = Math.floor(value)
  },
})
</script>

<template>
  <b-field class="rows-per-page" :horizontal="horizontal" label="Rows per page" :label-position="horizontal ? undefined : 'on-border'" grouped>
    <b-select v-model="choice" size="is-small" aria-label="Rows per page">
      <option v-for="n in PER_PAGE_OPTIONS" :key="n" :value="n">{{ n }}{{ n === 366 ? ' (a year of days)' : n === DEFAULT_PER_PAGE ? ' (default)' : '' }}</option>
      <option value="custom">Custom…</option>
    </b-select>
    <b-numberinput v-if="custom" v-model="typed" class="rows-per-page-custom" size="is-small" :min="1" :step="1" :controls="false" aria-label="Custom number of rows per page" />
  </b-field>
</template>
