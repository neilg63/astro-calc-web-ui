<script setup lang="ts">
/** The button that puts a view over the whole screen and back; see `useFullscreen`. */
defineProps<{ active: boolean }>()
defineEmits<{ toggle: [] }>()
</script>

<template>
  <b-tooltip class="fullscreen-toggle" :label="active ? 'Leave full screen (Esc)' : 'Full screen'" position="is-left">
    <b-button size="is-small" :icon-left="active ? 'fullscreen-exit' : 'fullscreen'" :aria-label="active ? 'Leave full screen' : 'Full screen'" :aria-pressed="active" @click="$emit('toggle')" />
  </b-tooltip>
</template>
