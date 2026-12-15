<script setup lang="ts">
import { usePreferencesStore } from '../stores/preferences'
import PlaceSearch from './PlaceSearch.vue'
import { useFormPanelField } from '../lib/formPanel'
import { useGeolocation } from '../lib/geolocation'

const prefs = usePreferencesStore()
// A minimised control panel names the place only where the form has these fields.
useFormPanelField('locations')
const { supported, locating, locate } = useGeolocation()
</script>

<template>
  <b-field class="location-fields" label="Location" size="is-small" grouped group-multiline>
    <PlaceSearch :target="prefs" :moment="prefs.moment" />
    <b-tooltip v-if="supported" class="use-location" label="Use my location" position="is-top">
      <b-button size="is-small" icon-left="crosshairs-gps" aria-label="Use my location" :loading="locating" @click="locate" />
    </b-tooltip>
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
