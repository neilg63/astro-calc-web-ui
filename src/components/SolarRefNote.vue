<script setup lang="ts">
import UtcTime from './UtcTime.vue'
import { solarRefName } from '../lib/lexicon'
import type { Moment } from '../api/types'

/** Says which crossing of the meridian an answer starts from, and until when it stays the same. */
defineProps<{ result: { ref?: string; date?: unknown; next_ref_date?: Moment } }>()
</script>

<template>
  <span v-if="result.ref" class="solar-ref-note">
    from {{ solarRefName(result.ref).toLowerCase() }} <UtcTime :value="(result.date as Moment)" />
    <template v-if="result.next_ref_date"> · the same until <UtcTime :value="result.next_ref_date" /></template>
  </span>
</template>
