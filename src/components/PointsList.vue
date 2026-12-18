<script setup lang="ts">
import { LEXICON } from '../lib/lexicon'
import { computed } from 'vue'
import DegreeValue from './DegreeValue.vue'
import { ayanamshaLabel } from '../lib/zodiac'
import type { Angles } from '../api/types'

/**
 * The chart points of a moment and place (`points` in the API) as a horizontal definition
 * list with short labels; each label's tooltip gives the full name. The points are tropical.
 * When an ayanamsha is given, the list starts with the sidereal ascendant, the only point
 * adjusted by it.
 */
const props = defineProps<{
  points: Angles
  /** The ayanamsha of the response, if one was chosen: its name and value in degrees. */
  ayanamsha?: { key?: string | null; name?: string; value: number } | null
  title?: string
}>()

/** The angles listed, in order: each with its short form and what that stands for. */
const POINTS = (Object.keys(LEXICON.anglesShort) as (keyof typeof LEXICON.anglesShort)[]).map((key) => [key, LEXICON.anglesShort[key], LEXICON.anglesFull[key]] as const)

interface PointItem {
  key: string
  label: string
  name: string
  value: number
  /** Display name of the ayanamsha the value is measured by; null for tropical. */
  ayanamsha: string | null
}

const items = computed<PointItem[]>(() => {
  const list: PointItem[] = POINTS.filter(([key]) => typeof props.points[key] === 'number').map(([key, label, name]) => ({
    key,
    label,
    name,
    value: props.points[key] as number,
    ayanamsha: null,
  }))
  const aya = props.ayanamsha
  if (aya && Number.isFinite(aya.value) && typeof props.points.ascendant === 'number') {
    const name = ayanamshaLabel(aya)
    list.unshift({
      key: 'sidasc',
      label: 'Sid. asc.',
      name: `Sidereal ascendant (${name})`,
      value: (((props.points.ascendant - aya.value) % 360) + 360) % 360,
      ayanamsha: name,
    })
  }
  return list
})
</script>

<template>
  <div class="points-list">
    <p v-if="title" class="points-list-title">{{ title }}</p>
    <dl class="points-list-items">
      <div v-for="item in items" :key="item.key" class="points-list-item" :class="`is-${item.key}`">
        <dt><b-tooltip :label="item.name" position="is-top" dashed>{{ item.label }}</b-tooltip></dt>
        <dd><DegreeValue :value="item.value" :ayanamsha="item.ayanamsha" /></dd>
      </div>
    </dl>
  </div>
</template>
