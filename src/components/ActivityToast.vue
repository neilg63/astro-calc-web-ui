<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { calculating, notice } from '../lib/activity'

/**
 * A small toast in the corner of the window: that the API is calculating something, for as
 * long as it is, or a passing notice. It is a popover, so it also shows over a drawing that
 * has the whole screen.
 */

/** The least time it is shown, so that a quick answer does not make it flash. */
const LEAST_MS = 600

const busy = ref(false)
let since = 0
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => calculating.value > 0,
  (now) => {
    clearTimeout(timer)
    if (now) {
      if (!busy.value) since = performance.now()
      busy.value = true
    } else {
      timer = setTimeout(() => (busy.value = false), Math.max(0, LEAST_MS - (performance.now() - since)))
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(timer))

const text = computed(() => (busy.value ? 'Calculating…' : notice.value))

const el = ref<HTMLElement | null>(null)
watch(
  () => text.value !== '',
  async (open) => {
    await nextTick()
    // Opened anew each time, so that it lands above whatever took the screen meanwhile.
    if (!el.value?.showPopover) return
    if (el.value.matches(':popover-open')) el.value.hidePopover()
    if (open) el.value.showPopover()
  },
  { immediate: true },
)
</script>

<template>
  <div ref="el" popover="manual" class="activity-toast" :class="{ 'is-shown': text, 'is-busy': busy }" role="status">
    <i v-if="busy" class="mdi mdi-loading" aria-hidden="true" />{{ text }}
  </div>
</template>
