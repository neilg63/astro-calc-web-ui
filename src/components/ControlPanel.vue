<script setup lang="ts">
import { computed, nextTick, provide, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { currentPlace, usePreferencesStore } from '../stores/preferences'
import { useDateFormat } from '../lib/dateFormat'
import { formatLatitudeDms, formatLongitudeDms } from '../lib/degrees'
import { FORM_PANEL } from '../lib/formPanel'
import { dateTimeStringToJul, julToDateTimeString } from '../lib/julian-date'
import { useTimeBasis } from '../lib/timeBasis'

/**
 * The control form at the head of a page: the box that holds its fields and its Calculate
 * button. The button in its bottom right corner minimises it to one line, which gives only
 * the moment and the place chosen, where the form has them; the choice is kept for every page.
 * The fields stay mounted while hidden, so the form goes on working.
 */
const prefs = usePreferencesStore()
const { formMinimised: minimised } = storeToRefs(prefs)

const moments = ref(0)
const locations = ref(0)
provide(FORM_PANEL, { moments, locations })

const dates = useDateFormat()
const basis = useTimeBasis()

/** The moment chosen: local where the place's offset is known, in the form the settings ask for; otherwise UTC. */
const momentText = computed(() => {
  const m = prefs.moment
  if (m.mode === 'now') return 'Now'
  if (m.mode === 'jd') return `JD ${m.jd}${m.tt ? ' TT' : ''}`
  const jd = dateTimeStringToJul(m.dt)
  if (jd === null) return m.dt
  return basis.offset.value === null ? `${julToDateTimeString(jd)} UTC` : dates.dateTime(jd, basis.offset.value)
})
const momentNote = computed(() => {
  const m = prefs.moment
  if (m.mode === 'now') return 'The present moment'
  if (m.mode === 'jd') return m.tt ? 'Julian Day (TT)' : 'Julian Day (UT)'
  const jd = dateTimeStringToJul(m.dt)
  if (jd === null) return ''
  return basis.offset.value === null ? 'UTC' : `Local time (${basis.offsetLabel.value}) · ${julToDateTimeString(jd)} UTC`
})

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const hasPlace = computed(() => isNumber(prefs.lat) && isNumber(prefs.lng))
/** The first part of the place's name: `Dunfermline` of `Dunfermline, Scotland (GB)`. */
const placeName = computed(() => currentPlace(prefs)?.text.split(',')[0]?.trim() ?? '')
const latText = computed(() => formatLatitudeDms(prefs.lat))
const lngText = computed(() => formatLongitudeDms(prefs.lng))
const placeNote = computed(() => `${currentPlace(prefs)?.text ?? 'Location'}: ${prefs.lat}°, ${prefs.lng}°`)

const root = ref<HTMLElement | null>(null)
/** From the summary straight to changing the place: the form opens with its place box entered. */
async function changePlace() {
  minimised.value = false
  await nextTick()
  root.value?.querySelector<HTMLInputElement>('.location-fields .place-search input')?.focus()
}
</script>

<template>
  <div ref="root" class="view-form box horizontal-form control-panel" :class="{ 'is-minimised': minimised }">
    <slot />
    <p v-if="minimised" class="control-panel-summary">
      <b-tooltip v-if="moments > 0" class="control-panel-moment" :label="momentNote" :active="!!momentNote" position="is-bottom" dashed>{{ momentText }}</b-tooltip>
      <span v-if="moments > 0 && locations > 0 && hasPlace" class="control-panel-pipe" aria-hidden="true">|</span>
      <b-tooltip v-if="locations > 0 && hasPlace" class="control-panel-place" :label="`${placeNote} (click to change)`" position="is-bottom" dashed>
        <button type="button" class="control-panel-place-button" @click="changePlace"><span v-if="placeName" class="control-panel-place-name">{{ placeName }}</span> {{ latText }} / {{ lngText }}</button>
      </b-tooltip>
      <span v-if="moments === 0 && !(locations > 0 && hasPlace)" class="control-panel-hidden">Options hidden</span>
    </p>
    <button
      type="button"
      class="control-panel-toggle"
      :aria-expanded="!minimised"
      :aria-label="minimised ? 'Show the form' : 'Minimise the form'"
      :title="minimised ? 'Show the form' : 'Minimise the form'"
      @click="minimised = !minimised"
    >
      <span class="control-panel-toggle-mark" aria-hidden="true">▾</span>
    </button>
  </div>
</template>
