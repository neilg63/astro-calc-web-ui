<script setup lang="ts">
import { computed } from 'vue'
import { LEXICON } from '../lib/lexicon'
import type { SolarRefKey } from '../lib/queryForms'

/**
 * Where a span of time starts: at the moment given, or at the Sun's last crossing of the
 * meridian at the place before it, above (solar noon) or below (solar midnight). From a
 * crossing the answer is the same for the whole solar day, whatever the time of the query.
 */
const props = defineProps<{ modelValue: SolarRefKey; label?: string }>()
const emit = defineEmits<{ 'update:modelValue': [SolarRefKey] }>()

const selected = computed({
  get: () => props.modelValue,
  set: (value: SolarRefKey) => emit('update:modelValue', value),
})
</script>

<template>
  <b-field class="solar-ref-select" :label="label ?? 'Start from'" title="Where the span starts" label-position="on-border">
    <b-select v-model="selected" size="is-small">
      <option value="">The time given</option>
      <option v-for="(name, key) in LEXICON.solarRefs" :key="key" :value="key">{{ name }} ({{ key.toUpperCase() }})</option>
    </b-select>
  </b-field>
</template>
