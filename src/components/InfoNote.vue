<script setup lang="ts">
/**
 * What a page or a pane shows, kept out of the way: a circled "i" at the right of the line
 * that follows, with the words in its tooltip.
 */
</script>

<template>
  <b-tooltip class="info-note" position="is-left" multilined>
    <button type="button" class="info-note-button" aria-label="About what is shown here"><b-icon icon="information-outline" size="is-small" /></button>
    <template #content><slot /></template>
  </b-tooltip>
</template>
