<script setup lang="ts">
import { LEXICON } from '../lib/lexicon'
import { computed } from 'vue'
import DegreeValue from './DegreeValue.vue'
import type { Angles } from '../api/types'

/** The chart points of a moment and place (`points` in the API): the ascendant and its relatives. */
/** `paired` spreads the points over the full width, two to a row: the ascendant beside the descendant, the MC beside the IC, and so on. */
/** `omit` leaves out points shown elsewhere on the page, by key. */
const props = defineProps<{ points: Angles; title?: string; paired?: boolean; omit?: string[] }>()

/** The angles listed, in order, with their names. */
const LABELS = Object.entries(LEXICON.angles) as [keyof typeof LEXICON.angles, string][]

const rows = computed(() => LABELS.filter(([key]) => typeof props.points[key] === 'number' && !props.omit?.includes(key)).map(([key, label]) => ({ key, label, value: props.points[key] })))
/** The same points two to a row, in their listed order. */
const pairs = computed(() => {
  const list = rows.value
  return Array.from({ length: Math.ceil(list.length / 2) }, (_, i) => ({ key: list[2 * i].key, first: list[2 * i], second: list[2 * i + 1] ?? null }))
})
</script>

<template>
  <div class="points-table" :class="{ 'is-paired': paired }">
    <p v-if="title" class="points-table-title">{{ title }}</p>
    <b-table v-if="paired" :data="pairs" striped narrowed>
      <b-table-column label="Point" v-slot="props"><span :title="props.row.first.key">{{ props.row.first.label }}</span></b-table-column>
      <b-table-column label="Longitude" v-slot="props"><DegreeValue :value="props.row.first.value" :ayanamsha="null" /></b-table-column>
      <b-table-column label="Point" v-slot="props"><span v-if="props.row.second" :title="props.row.second.key">{{ props.row.second.label }}</span></b-table-column>
      <b-table-column label="Longitude" v-slot="props"><DegreeValue v-if="props.row.second" :value="props.row.second.value" :ayanamsha="null" /></b-table-column>
    </b-table>
    <b-table v-else :data="rows" striped narrowed>
      <b-table-column field="label" label="Point" v-slot="props"><span :title="props.row.key">{{ props.row.label }}</span></b-table-column>
      <b-table-column field="value" label="Longitude" v-slot="props"><DegreeValue :value="props.row.value" :ayanamsha="null" /></b-table-column>
    </b-table>
  </div>
</template>
