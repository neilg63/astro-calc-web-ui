<script setup lang="ts">
import PerspectiveSelect from './PerspectiveSelect.vue'
import RowsPerPage from './RowsPerPage.vue'
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { DATE_FORMATS, TIME_FORMATS, useDateFormat } from '../lib/dateFormat'
import { currentJulianDay } from '../lib/julian-date'
import { usePreferencesStore } from '../stores/preferences'
import { useReferenceStore } from '../stores/reference'

const prefs = usePreferencesStore()
const { cs, ps, defaultOrb, theme, autoRecalc, dateFormat, timeFormat } = storeToRefs(prefs)

/** A sample of the formats in force, so that a choice shows what it does. */
const dates = useDateFormat()
const sample = computed(() => dates.dateTime(currentJulianDay(), -new Date().getTimezoneOffset() * 60))

const reference = useReferenceStore()
const { loading: referenceLoading, error: referenceError } = storeToRefs(reference)

function reload() {
  reference.loadAll(true)
}

function resetPreferences() {
  prefs.resetToDefaults()
}
</script>

<template>
  <section class="settings-panel">
    <p class="settings-note help">Preferences are saved to this browser's local storage.</p>

    <div class="settings-form">
      <div class="columns is-multiline">
        <div class="column is-half">
          <b-field horizontal label="Default orb (°)">
            <b-numberinput v-model="defaultOrb" step="any" :min="0.1" :controls="false" size="is-small" />
          </b-field>
        </div>
        <div class="column is-half">
          <b-field horizontal label="Coord. system">
            <b-select v-model="cs" size="is-small" expanded>
              <option value="ecl">Ecliptic</option>
              <option value="equ">Equatorial</option>
              <option value="hor">Horizontal</option>
            </b-select>
          </b-field>
        </div>
        <div class="column is-half">
          <PerspectiveSelect v-model="ps" horizontal />
        </div>
        <div class="column is-half">
          <b-field horizontal label="Colour scheme">
            <b-select v-model="theme" size="is-small" expanded>
              <option value="system">Follow the system</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </b-select>
          </b-field>
        </div>
        <div class="column is-half">
          <RowsPerPage horizontal />
        </div>
        <div class="column is-half">
          <b-field class="date-format-setting" horizontal label="Preferred date format">
            <b-select v-model="dateFormat" size="is-small" expanded>
              <option v-for="f in DATE_FORMATS" :key="f.key" :value="f.key">{{ f.label }}</option>
            </b-select>
          </b-field>
        </div>
        <div class="column is-half">
          <b-field class="time-format-setting" horizontal label="Time format">
            <b-select v-model="timeFormat" size="is-small" expanded>
              <option v-for="f in TIME_FORMATS" :key="f.key" :value="f.key">{{ f.label }}</option>
            </b-select>
          </b-field>
        </div>
        <div class="column is-full">
          <p class="date-format-sample help">Local times are shown like this: <strong>{{ sample }}</strong>. UTC times, Julian Days and exports stay in the ISO form, 2026-12-07 19:34:05.</p>
        </div>
        <div class="column is-full">
          <b-field class="auto-recalc-setting" horizontal label="Recalculate" message="Off: a changed form is flagged and waits for the Calculate button. On: a page calculates as it opens, and again when you leave a control you have changed. Bulk always waits for the button.">
            <b-switch v-model="autoRecalc" size="is-small">Automatically, when you leave a changed control</b-switch>
          </b-field>
        </div>
      </div>

      <div class="settings-actions buttons mt-2">
        <b-button @click="reload" :loading="referenceLoading" size="is-small">Reload reference data</b-button>
        <b-button type="is-danger" outlined @click="resetPreferences" size="is-small">Reset preferences</b-button>
      </div>
      <b-notification v-if="referenceError" type="is-danger" :closable="false">{{ referenceError }}</b-notification>
    </div>
  </section>
</template>
