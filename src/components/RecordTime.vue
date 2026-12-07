<script setup lang="ts">
import { computed } from 'vue'
import { formatJd, momentJd, offsetClock, type MomentLike } from '../lib/format'
import { useDateFormat } from '../lib/dateFormat'

/**
 * A record's own date-time, always shown as UTC whatever the app-wide choice of times, since
 * each record may have its own offset. The tooltip gives the local time with that offset
 * (`Local time 2003-03-03 09:34:00 -05:00`) where the record has one, and the Julian Day.
 */
const props = defineProps<{ value: MomentLike; tzo?: number | null }>()

const dates = useDateFormat()
const jd = computed(() => momentJd(props.value))
const note = computed(() => {
  if (jd.value === null) return ''
  const local = props.tzo ? `Local time ${dates.dateTime(jd.value, props.tzo)} ${offsetClock(props.tzo)} · ` : 'UTC · '
  return `${local}Julian Day ${jd.value.toFixed(5)}`
})
</script>

<template>
  <b-tooltip v-if="jd !== null" class="utc-time has-time is-utc record-time" :label="note" position="is-top" dashed>{{ formatJd(jd, 'utc') }}</b-tooltip>
  <span v-else class="utc-time record-time">—</span>
</template>
