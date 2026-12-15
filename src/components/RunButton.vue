<script setup lang="ts">
import { computed, effect, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { withRunMode, type RunMode } from '../api/useEndpoint'
import { editedControl, isEditing } from '../lib/editing'
import { usePreferencesStore } from '../stores/preferences'

/**
 * The button that sends a form's query: a large play arrow with no visible label, named
 * "Calculate" by its tooltip and to screen readers.
 *
 * It also knows when the results on the page are out of date. The click handler builds the
 * query, so everything it reads while doing so is what the results depend on: the form's
 * fields, the place, the API address. When any of that changes afterwards the button is
 * marked `is-stale` and a note above it says so.
 *
 * With the "Recalculate automatically" preference on, as it is unless turned off, a page
 * sends its query as it opens, and again once the form has changed. It never does so while a
 * control is being edited, only when the focus has left it (see `lib/editing`), and it waits
 * `SETTLE_MS` more, so that a run of changes costs one request. A form with something
 * missing sends nothing until it is filled in.
 */
const props = defineProps<{
  loading?: boolean
  /** Never sends by itself: for a form whose query is too heavy to send unasked. */
  manual?: boolean
}>()
const prefs = usePreferencesStore()
const auto = computed(() => prefs.autoRecalc && !props.manual)

/** How long a form must have been left alone before it is recalculated automatically. */
const SETTLE_MS = 600
const emit = defineEmits<{ click: [] }>()

/** Whether the form has changed since the query on show was sent. */
const stale = ref(false)
/** Whether the last automatic query was held back because something is missing from the form. */
const incomplete = ref(false)
let stopTracking: (() => void) | undefined
let timer: ReturnType<typeof setTimeout> | undefined
/** Whether any query has been answered or sent since the page opened. */
let sent = false

function untrack() {
  stopTracking?.()
  stopTracking = undefined
  clearTimeout(timer)
}

/** Starts, or restarts, the wait before an automatic recalculation. */
function schedule() {
  clearTimeout(timer)
  if (!auto.value) return
  timer = setTimeout(() => {
    // Leaving the control starts the wait again.
    if (stale.value && !isEditing()) send('auto')
  }, SETTLE_MS)
}

/**
 * Sends the query. `mode` says how it is answered (see `RunMode`): a page moving between its
 * tabs passes `kept`.
 */
async function send(mode: RunMode = 'fresh') {
  untrack()
  const wasStale = stale.value
  stale.value = false
  incomplete.value = false
  // The handler runs once, here; each later change to what it read calls the scheduler instead.
  let stopRunner = () => {}
  const answered = withRunMode(mode, () => {
    const runner = effect(() => emit('click'), {
      scheduler: () => {
        stale.value = true
        schedule()
      },
    })
    stopRunner = () => runner.effect.stop()
  })
  stopTracking = stopRunner
  sent ||= answered
  if (mode === 'auto') {
    // With something missing the form is still followed, for when it is filled in.
    if (!answered) {
      incomplete.value = true
      stale.value = wasStale
    }
    return
  }
  // A handler that sent nothing (a form it would not accept, or a page opening with nothing
  // kept) left no results to go stale.
  await nextTick()
  if (!answered && !props.loading && !stale.value) untrack()
}

/** A page opening: it calculates, or with automatic recalculation off shows what it showed before for the same criteria. */
function open() {
  // A page whose form fills late opens again, which is for nothing if the query has gone.
  if (!props.manual && !sent) send(auto.value ? 'auto' : 'preload')
}
onMounted(open)

// Leaving a control is what lets its change through.
watch(editedControl, (control) => {
  if (!control && stale.value) schedule()
})

// Turning the preference on or off applies to a form that is already waiting.
watch(auto, () => {
  if (stale.value) schedule()
})

onBeforeUnmount(untrack)

const note = computed(() => {
  if (!auto.value) return 'Settings changed: recalculate to update the results'
  if (incomplete.value) return 'Something is missing from the form'
  return editedControl.value ? 'Settings changed: recalculates when you leave the field' : 'Settings changed: recalculating…'
})

// A page may send the query itself, as when a tab that shows other results is chosen.
defineExpose({ send, open })
</script>

<template>
  <div class="run-button" :class="{ 'is-stale': stale }">
    <b-tooltip :label="stale ? 'Recalculate' : 'Calculate'" position="is-left">
      <b-button type="is-primary" icon-left="play" :aria-label="stale ? 'Recalculate' : 'Calculate'" :loading="loading" @click="send()" />
    </b-tooltip>
    <p v-if="stale" class="run-button-note" role="status">{{ note }}</p>
  </div>
</template>
