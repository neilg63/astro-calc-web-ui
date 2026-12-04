<script setup lang="ts">
import { computed } from 'vue'

/**
 * How many samples a day a timeline takes, chosen from a list that says what each number
 * means: `24: hourly`, `48: every 30 min`. Each timeline offers its own numbers.
 */
const props = defineProps<{
  modelValue: number
  /** The numbers on offer; the general set, daily to hourly, when none are given. */
  options?: number[]
  label?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [number] }>()

const DEFAULT_OPTIONS = [1, 2, 4, 8, 24]

/** What a number of samples a day comes to as a step: `daily`, `hourly`, `every 6 hours`, `every 15 min`. */
function interval(perDay: number): string {
  if (perDay === 1) return 'daily'
  if (perDay === 24) return 'hourly'
  const minutes = 1440 / perDay
  if (minutes >= 60 && Number.isInteger(minutes / 60)) return `every ${minutes / 60} hours`
  return `every ${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} min`
}

/** The list, with the value in force added if it is not one of them, so that it still shows. */
const choices = computed(() => {
  const list = props.options ?? DEFAULT_OPTIONS
  return list.includes(props.modelValue) ? list : [...list, props.modelValue].sort((a, b) => a - b)
})

const selected = computed({
  get: () => props.modelValue,
  set: (value: number) => emit('update:modelValue', value),
})
</script>

<template>
  <b-field class="per-day-select" :label="label ?? 'Per day'" title="Samples per day" label-position="on-border">
    <b-select v-model="selected" size="is-small">
      <option v-for="n in choices" :key="n" :value="n">{{ n }}: {{ interval(n) }}</option>
    </b-select>
  </b-field>
</template>
