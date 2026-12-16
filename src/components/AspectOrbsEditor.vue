<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { AspectDef } from '../stores/preferences'
import { aspectByAngle, aspectDegrees, aspectName, aspects, suggestedOrb } from '../lib/aspects'
import AspectName from './AspectName.vue'

const props = defineProps<{ modelValue: AspectDef[] }>()
const emit = defineEmits<{ 'update:modelValue': [AspectDef[]] }>()

/** Aspects not yet in the list, most important first. */
const available = computed(() =>
  aspects.filter((a) => !props.modelValue.some((row) => aspectByAngle(row.angle)?.key === a.key)).sort((a, b) => a.weight - b.weight),
)

const toAdd = ref('')
watch(
  available,
  (list) => {
    if (!list.some((a) => a.key === toAdd.value)) toAdd.value = list[0]?.key ?? ''
  },
  { immediate: true },
)

/** The angle of the aspect chosen in the list, for its tooltip. */
const toAddDegrees = computed(() => {
  const aspect = aspects.find((a) => a.key === toAdd.value)
  return aspect ? aspectDegrees(aspect.deg) : ''
})

/** Whether an aspect is being chosen: the list is open and the + is a tick that confirms it. */
const choosing = ref(false)
const addRowElement = ref<HTMLElement>()

async function startChoosing() {
  choosing.value = true
  await nextTick()
  addRowElement.value?.querySelector('select')?.focus()
}

function cancelChoosing() {
  if (!choosing.value) return
  choosing.value = false
  addRowElement.value?.querySelector('button')?.focus()
}

const addLabel = computed(() => (choosing.value ? `Add ${toAdd.value}` : 'Add new aspect'))

function addRow() {
  const aspect = aspects.find((a) => a.key === toAdd.value)
  choosing.value = false
  if (!aspect) return
  emit('update:modelValue', [...props.modelValue, { angle: aspect.deg, orb: suggestedOrb(aspect.key) }])
}

function removeRow(index: number) {
  emit(
    'update:modelValue',
    props.modelValue.filter((_, i) => i !== index),
  )
}

function updateOrb(index: number, orb: number) {
  emit(
    'update:modelValue',
    props.modelValue.map((row, i) => (i === index ? { ...row, orb } : row)),
  )
}
</script>

<template>
  <b-field label="Aspects (orb in degrees)" class="aspect-orbs-editor">
    <div class="aspect-orbs-list">
      <div v-for="(row, i) in modelValue" :key="row.angle" class="aspect-orbs-row">
        <span class="aspect-orbs-name"><AspectName :angle="row.angle" /></span>
        <b-numberinput
          class="aspect-orbs-orb"
          :model-value="row.orb"
          @update:model-value="(v: number) => updateOrb(i, v)"
          step="any"
          :min="0.1"
          :controls="false"
          size="is-small"
        />
        <b-tooltip v-if="modelValue.length > 1" class="aspect-orbs-remove-tip" :label="`Remove ${aspectName(row.angle)}`" position="is-top">
          <b-button class="aspect-orbs-remove" type="is-danger" size="is-small" outlined icon-left="minus" :aria-label="`Remove ${aspectName(row.angle)}`" @click="removeRow(i)" />
        </b-tooltip>
      </div>
      <div v-if="available.length" ref="addRowElement" class="aspect-orbs-row aspect-orbs-add-row" @keydown.esc="cancelChoosing">
        <b-tooltip v-if="choosing" class="aspect-orbs-select" :label="toAddDegrees" position="is-top">
          <b-select v-model="toAdd" size="is-small" expanded aria-label="Aspect to add">
            <option v-for="a in available" :key="a.key" :value="a.key" :title="aspectDegrees(a.deg)">{{ a.key }}</option>
          </b-select>
        </b-tooltip>
        <b-tooltip class="aspect-orbs-add-tip" :label="addLabel" position="is-top">
          <b-button class="aspect-orbs-add" :class="{ 'is-confirm': choosing }" type="is-primary" size="is-small" outlined :icon-left="choosing ? 'check' : 'plus'" :aria-label="addLabel" @click="choosing ? addRow() : startChoosing()" />
        </b-tooltip>
      </div>
    </div>
  </b-field>
</template>
