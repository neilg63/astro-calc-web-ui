<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { formatJd, momentJd, type JdDisplayMode, type MomentLike } from '../lib/format'
import { shownTimes, useTimeBasis } from '../lib/timeBasis'
import LocalDateTime from './LocalDateTime.vue'
import { useDateFormat } from '../lib/dateFormat'

/**
 * A date-time: UTC as `YYYY-MM-DD hh:mm:ss`, local clock time at the stored location's offset
 * in the locale's or the settings' form (see `LocalDateTime`), or a Julian Day, following the
 * app-wide choice unless `mode` fixes it. Its tooltip,
 * in the style of the longitude tooltips, says which it is and gives the other forms.
 */
const props = defineProps<{ value: MomentLike; mode?: JdDisplayMode }>()

const basis = useTimeBasis()
const dates = useDateFormat()
const shown = computed<JdDisplayMode>(() => (props.mode === 'local' && basis.offset.value === null ? 'utc' : (props.mode ?? basis.mode.value)))
const jd = computed(() => momentJd(props.value))
const text = computed(() => formatJd(props.value, shown.value, basis.offset.value ?? 0))
const tooltip = computed(() => {
  if (jd.value === null) return ''
  if (shown.value === 'jd') return `Julian Day (UT) · ${formatJd(jd.value)} UTC`
  if (shown.value === 'local') return `Local time (${basis.offsetLabel.value}) · ${formatJd(jd.value)} UTC · Julian Day ${jd.value.toFixed(5)}`
  // Beside a UTC time, the clock time at the place where its offset is known, as the settings write it.
  const local = basis.offset.value === null ? '' : `Local time (${basis.offsetLabel.value}) ${dates.dateTime(jd.value, basis.offset.value)} · `
  return `UTC · ${local}Julian Day ${jd.value.toFixed(5)}`
})

// Times that follow the shared choice make the result panel show its selector.
const follows = props.mode === undefined
onMounted(() => {
  if (follows) shownTimes.value += 1
})
onBeforeUnmount(() => {
  if (follows) shownTimes.value -= 1
})
</script>

<template>
  <b-tooltip v-if="jd !== null" :label="tooltip" position="is-top" dashed class="utc-time has-time" :class="`is-${shown}`"><LocalDateTime v-if="shown === 'local'" :value="jd" :offset="basis.offset.value ?? 0" /><template v-else>{{ text }}</template></b-tooltip>
  <span v-else class="utc-time">{{ text }}</span>
</template>
