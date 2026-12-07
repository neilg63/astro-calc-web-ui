import { inject, onBeforeUnmount, onMounted, type InjectionKey, type Ref } from 'vue'

/**
 * What a control panel (`ControlPanel.vue`) knows of the fields inside it: how many moment
 * and location field sets are on show. Its one-line summary, shown when the panel is
 * minimised, gives the moment and the place only where the form has them.
 */
export interface FormPanelFields {
  moments: Ref<number>
  locations: Ref<number>
}

export const FORM_PANEL: InjectionKey<FormPanelFields> = Symbol('form-panel')

/** Called by a field set to say it is in the panel, for as long as it is mounted. */
export function useFormPanelField(kind: keyof FormPanelFields) {
  const panel = inject(FORM_PANEL, null)
  if (!panel) return
  onMounted(() => (panel[kind].value += 1))
  onBeforeUnmount(() => (panel[kind].value -= 1))
}
