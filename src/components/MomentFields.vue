<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { currentJulianDay, dateTimeStringToJul, julToIsoDateTime } from '../lib/julian-date'
import type { MomentForm } from '../lib/queryForms'
import { currentPlace, usePreferencesStore } from '../stores/preferences'
import LocalTimeField from './LocalTimeField.vue'
import { useFormPanelField } from '../lib/formPanel'

const props = defineProps<{ form: MomentForm; label?: string }>()
const prefs = usePreferencesStore()
// A minimised control panel gives the moment only where the form has these fields.
useFormPanelField('moments')

/**
 * With a place whose time zone is known the date-time is typed as clock time there, and UTC
 * is shown beside the label, not typed, unless the UTC box is ticked. That holds however far
 * the zone is from UTC: London's clock is local time in winter too. UTC is always typed where
 * there is no zone, or it cannot be asked.
 */
const zoneFailed = ref(false)
const isLocal = computed(() => !!currentPlace(prefs)?.zone)

// Typing in UTC, the results are read in UTC too, and back in local time once it is unticked.
// The selector over a result can still change how they are shown afterwards.
watch(
  () => props.form.utc,
  (utc) => {
    prefs.times = utc ? 'utc' : 'local'
    prefs.timesChosen = true
  },
)

const SCALE_TIP = 'Read the time as Terrestrial Time (TT), not Universal Time (UT). ΔT = TT − UT.'

/**
 * Carries the moment across when the mode changes, so switching between date-time and
 * Julian Day shows the same instant, and leaving "Now" starts from the present time.
 */
function changeMode(mode: MomentForm['mode']) {
  const form = props.form
  const jd = form.mode === 'jd' ? form.jd : form.mode === 'dt' ? dateTimeStringToJul(form.dt) : currentJulianDay()
  if (jd !== null && Number.isFinite(jd)) {
    if (mode === 'dt') form.dt = julToIsoDateTime(jd)
    if (mode === 'jd') form.jd = Number(jd.toFixed(6))
  }
  form.mode = mode
}

/** The present time in UTC, to the second: what "Now" stands for, kept ticking while shown. */
const utcNow = () => new Date().toISOString().slice(0, 19).replace('T', ' ')
const now = ref(utcNow())
let ticker: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  ticker = setInterval(() => (now.value = utcNow()), 1000)
})
onUnmounted(() => clearInterval(ticker))
</script>

<template>
  <b-field class="moment-fields"  size="is-small" :label="label ?? 'Date and time'" grouped group-multiline>

    <b-field class="moment-mode" label="Moment" label-position="on-border">
      <b-select :model-value="form.mode" size="is-small" @update:model-value="changeMode">
        <option value="now">Now</option>
        <option value="dt">Date / time</option>
        <option value="jd">Julian Day</option>
      </b-select>
    </b-field>
    
    <template v-if="form.mode === 'dt'">
      <b-field v-if="!isLocal || zoneFailed" :label="form.tt ? 'Date-time (TT)' : 'Date-time (UTC)'" label-position="on-border" :title="form.tt ? 'Read as Terrestrial Time, not local time' : 'Read as UTC (Universal Time), not local time'">
        <b-input size="is-small" v-model="form.dt" type="datetime-local" step="1" />
      </b-field>
      <LocalTimeField :target="prefs" :form="form" :utc="form.utc" :scale-name="form.tt ? 'TT' : undefined" @failed="(value: boolean) => (zoneFailed = value)" />
    </template>
    <b-field v-else-if="form.mode === 'jd'" :label="form.tt ? 'Julian Day (TT)' : 'Julian Day (UT)'" label-position="on-border">
      <b-numberinput size="is-small" v-model="form.jd" step="any" :controls="false" />
    </b-field>
    <button v-else type="button" class="moment-now" title="Click to edit this date and time" @click="changeMode('dt')">
      <span class="moment-now-time">{{ now }}</span> <span class="moment-now-zone">UTC</span>
    </button>
    <b-tooltip v-if="form.mode === 'dt' && isLocal && !zoneFailed" class="moment-scale" label="Enter the date and time in UTC, not local time." position="is-bottom">
      <b-checkbox size="is-small" v-model="form.utc">UTC</b-checkbox>
    </b-tooltip>
    <b-tooltip v-if="form.mode !== 'now'" class="moment-scale" :label="SCALE_TIP" position="is-bottom" multilined>
      <b-checkbox size="is-small" v-model="form.tt">ΔT</b-checkbox>
    </b-tooltip>
  </b-field>
</template>
