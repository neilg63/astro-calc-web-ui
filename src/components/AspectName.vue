<script setup lang="ts">
import { aspectDegrees, aspectName } from '../lib/aspects'

/** An aspect by name, with its angle in a tooltip. An angle with no name is shown as it is. */
defineProps<{ angle: number }>()
</script>

<template>
  <b-tooltip class="aspect-name" :label="aspectDegrees(angle)" position="is-top" dashed>{{ aspectName(angle) }}</b-tooltip>
</template>
