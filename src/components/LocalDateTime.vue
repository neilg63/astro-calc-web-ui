<script setup lang="ts">
import { computed } from 'vue'
import { useDateFormat } from '../lib/dateFormat'
import { julToIsoDateTime } from '../lib/julian-date'

/**
 * A local date-time written for reading: in the form of the browser's locale, or as the
 * settings fix the date and the clock. `value` is a Julian Day and `offset` the clock's
 * seconds east of UTC. `part` shows the date or the time alone.
 *
 * UTC times and technical contexts do not use this: they stay `YYYY-MM-DD hh:mm:ss`.
 */
const props = withDefaults(defineProps<{ value: number; offset?: number; part?: 'both' | 'date' | 'time'; seconds?: boolean }>(), {
  offset: 0,
  part: 'both',
  seconds: true,
})

const format = useDateFormat()
const text = computed(() =>
  props.part === 'date' ? format.date(props.value, props.offset) : props.part === 'time' ? format.time(props.value, props.offset, props.seconds) : format.dateTime(props.value, props.offset, props.seconds),
)
/** The machine-readable form, in the same local clock time. */
const machine = computed(() => julToIsoDateTime(props.value, props.offset))
</script>

<template>
  <time class="local-date-time" :class="`is-${part}`" :datetime="machine">{{ text }}</time>
</template>
