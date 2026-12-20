<script setup lang="ts">
import { BODY_ALIASES as ALIASES, bodySymbol, withBodySymbol } from '../lib/bodies'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useReferenceStore } from '../stores/reference'
import type { BodySetKey } from '../stores/preferences'
import { BODY_SETS, CUSTOM_TIP, bodySetKeys, inferBodyChoice, useBodyChoice } from '../lib/bodySets'
import { hiddenBodies, perspective, perspectiveBodies, perspectiveNote } from '../lib/perspectives'
import GlyphText from './GlyphText.vue'
import TagPicker from './TagPicker.vue'

/**
 * The bodies of a request: a row of buttons, one for each ready-made set (see `lib/bodySets`)
 * and one for a custom list, which alone shows the tag input below the row. Given a `view`,
 * the page's id, the choice is kept for that page in the preferences.
 *
 * Given the `perspective`, the list follows it: bodies that cannot be observed from there
 * leave the list and the Earth joins it away from the Earth, with a note below saying so. A
 * return to a perspective that shows them puts those bodies back.
 */
const props = defineProps<{
  modelValue: string[]
  label?: string
  perspective?: string
  /** The id the choice is kept under: the page, or `page.pane` where panes have their own. */
  view?: string
  /** The sets on offer, where the page does not take them all. */
  sets?: BodySetKey[]
  /** Bodies the page never takes: left out of every set. */
  exclude?: string[]
  /** The order the page lists bodies in, where it is not the sets' own. */
  order?: string[]
}>()
const emit = defineEmits<{ 'update:modelValue': [string[]] }>()
const reference = useReferenceStore()

onMounted(() => reference.loadAll())

const setOptions = computed(() => ({ exclude: props.exclude, order: props.order }))
const choice = props.view ? useBodyChoice(props.view, props.modelValue, setOptions.value) : reactive(inferBodyChoice(props.modelValue, setOptions.value))

function bodyName(key: string): string {
  return reference.bodies.find((b) => b.key === key)?.name ?? key
}

/** The sets as buttons. A page that leaves bodies out names what is left in each tooltip. */
const offered = computed(() =>
  BODY_SETS.filter((s) => !props.sets || props.sets.includes(s.key))
    .map((s) => {
      const keys = bodySetKeys(s.key, setOptions.value)
      const icons = s.icons?.filter((k) => keys.includes(k)).map(bodySymbol).join(' ')
      return { key: s.key as BodySetKey, label: s.label, plus: s.plus, icons, tip: props.exclude?.length ? keys.map(bodyName).join(', ') : s.tip, keys }
    })
    .filter((s) => s.keys.length > 0),
)
// A set kept from before that this page no longer offers gives way to the custom list.
if (choice.set !== 'custom' && !offered.value.some((s) => s.key === choice.set)) choice.set = 'custom'

const custom = computed(() => choice.set === 'custom')

/**
 * The bodies on offer: those the perspective can show. The API lists the Earth as unavailable,
 * as it is from the Earth; from another centre it is a body like any other.
 */
const options = computed(() => {
  const hidden = [...(props.perspective ? hiddenBodies(props.perspective) : []), ...(props.exclude ?? [])]
  const offEarth = props.perspective !== undefined && !perspective(props.perspective).earth
  return reference.bodies
    .filter((b) => (b.available || (offEarth && b.key === 'ea')) && !hidden.includes(b.key))
    .map((b) => ({ key: b.key, label: withBodySymbol(b.key, ALIASES[b.key] ? `${ALIASES[b.key]} (${b.name})` : b.name) }))
})

/** The bodies the present perspective took out of the list, with the places they held. */
const suppressed = ref<{ key: string; index: number }[]>([])
/** Whether the Earth in the list was put there by the perspective. */
const earthAdded = ref(false)

/** A list as it was before the perspective acted on it. */
function unadapted(listed: string[]): string[] {
  let keys = [...listed]
  if (earthAdded.value) keys = keys.filter((k) => k !== 'ea')
  for (const s of suppressed.value) {
    if (!keys.includes(s.key)) keys.splice(Math.min(s.index, keys.length), 0, s.key)
  }
  return keys
}

/** Sends a list as the perspective shows it, keeping what that took out and added. */
function adapt(keys: string[]) {
  const adapted = props.perspective ? perspectiveBodies(keys, props.perspective) : { keys, dropped: [], earthAdded: false }
  suppressed.value = adapted.dropped.map((key) => ({ key, index: keys.indexOf(key) }))
  earthAdded.value = adapted.earthAdded
  if (adapted.keys.join() !== props.modelValue.join()) emit('update:modelValue', adapted.keys)
}

watch(
  () => [choice.set, props.perspective] as const,
  ([set]) => adapt(set === 'custom' ? choice.custom : bodySetKeys(set, setOptions.value)),
  { immediate: true },
)

/** The custom list edited by hand: it is kept as it would be from a perspective that shows everything. */
function edit(keys: string[]) {
  choice.custom = unadapted(keys)
  emit('update:modelValue', keys)
}

const note = computed(() => {
  if (!props.perspective) return ''
  // The Earth is only "added" while it is still in the list: it can be taken out again by hand.
  return perspectiveNote(suppressed.value.map((s) => bodyName(s.key)), earthAdded.value && props.modelValue.includes('ea'))
})
</script>

<template>
  <div class="field body-select" :class="{ 'is-custom': custom }">
    <div class="body-select-row">
      <span class="body-select-label">{{ label ?? 'Bodies' }}</span>
      <div class="body-select-sets" role="group" :aria-label="label ?? 'Bodies'">
        <b-tooltip v-for="set in offered" :key="set.key" :label="set.tip" position="is-top">
          <b-button size="is-small" :type="set.key === choice.set ? 'is-primary' : undefined" :aria-pressed="set.key === choice.set" :aria-label="set.icons ? set.tip : set.plus ? `${set.label} plus` : undefined" @click="choice.set = set.key">
            <GlyphText :text="set.icons || set.label" /><span v-if="set.plus" class="mdi mdi-plus-thick body-select-plus" aria-hidden="true"></span>
          </b-button>
        </b-tooltip>
        <b-tooltip :label="CUSTOM_TIP" position="is-top">
          <b-button size="is-small" :type="custom ? 'is-primary' : undefined" :aria-pressed="custom" @click="choice.set = 'custom'">Custom</b-button>
        </b-tooltip>
      </div>
    </div>
    <TagPicker v-if="custom" :model-value="props.modelValue" @update:model-value="edit" :options="options" placeholder="Add a body" item-name="body" />
    <p v-if="note" class="help body-select-note">{{ note }}</p>
  </div>
</template>
