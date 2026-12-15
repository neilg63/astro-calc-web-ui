import { shallowRef } from 'vue'

/**
 * The control being edited: the field or list that has the focus and has been typed in or
 * changed since it got it. Nothing is, once the focus leaves it or Enter is pressed in it.
 * Buttons, switches and sliders are never edited: a click on one is complete in itself.
 */
export const editedControl = shallowRef<HTMLElement | null>(null)

const EDITABLE = 'select, textarea, input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit], [type=file])'

/** Whether a control is being edited now. One taken off the page with the focus in it says nothing as it goes. */
export function isEditing(): boolean {
  if (editedControl.value && document.activeElement !== editedControl.value) editedControl.value = null
  return editedControl.value !== null
}

document.addEventListener(
  'input',
  (event) => {
    const target = event.target
    if (target instanceof HTMLElement && target === document.activeElement && target.matches(EDITABLE)) editedControl.value = target
  },
  true,
)
document.addEventListener('focusout', () => (editedControl.value = null), true)
document.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) editedControl.value = null
  },
  true,
)
