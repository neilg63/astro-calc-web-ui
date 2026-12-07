<script setup lang="ts">
import { usePreferencesStore } from '../stores/preferences'
import PlaceSearch from './PlaceSearch.vue'
import { useFormPanelField } from '../lib/formPanel'

const prefs = usePreferencesStore()
// A minimised control panel names the place only where the form has these fields.
useFormPanelField('locations')
</script>

<template>
  <b-field class="location-fields" label="Location" size="is-small" grouped group-multiline>
    <PlaceSearch :target="prefs" :moment="prefs.moment" />
    <b-field class="location-latitude" label="Latitude" label-position="on-border">
      <b-numberinput v-model="prefs.lat" step="any" :min="-90" :max="90" :controls="false" size="is-small" />
    </b-field>
    <b-field class="location-longitude" label="Longitude" label-position="on-border">
      <b-numberinput v-model="prefs.lng" step="any" :min="-180" :max="180" :controls="false" size="is-small" />
    </b-field>
    <b-field class="location-altitude" label="Altitude (m)" label-position="on-border">
      <b-numberinput v-model="prefs.alt" step="any" :controls="false" size="is-small" />
    </b-field>
  </b-field>
</template>
