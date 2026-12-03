import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

/**
 * Shows one element over the whole screen and back. `active` follows the browser, so leaving
 * with Esc is noticed too.
 *
 * Where the browser cannot or will not go full screen (an iPhone, an embedded frame), the
 * element fills the window instead: it takes the class `is-maximised`, which the stylesheet
 * treats like `:fullscreen`, and Esc leaves that as well.
 */
export function useFullscreen(target: Ref<HTMLElement | null>) {
  const active = ref(false)
  /** Filling the window by class, without the browser's own full screen. */
  let maximised = false

  function setMaximised(on: boolean) {
    maximised = on
    target.value?.classList.toggle('is-maximised', on)
    // The page behind must not scroll while the view covers it.
    document.documentElement.classList.toggle('has-maximised-view', on)
    active.value = on || native()
  }

  const native = () => target.value !== null && document.fullscreenElement === target.value
  const sync = () => {
    // The browser's own full screen arrived after all: the stand-in is no longer needed.
    if (native() && maximised) return setMaximised(false)
    active.value = native() || maximised
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && maximised) setMaximised(false)
  }

  onMounted(() => {
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('keydown', onKey)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('fullscreenchange', sync)
    document.removeEventListener('keydown', onKey)
    if (maximised) setMaximised(false)
  })

  async function toggle() {
    if (maximised) return setMaximised(false)
    if (native()) {
      await document.exitFullscreen().catch(() => {})
      return
    }
    try {
      if (!document.fullscreenEnabled || !target.value) throw new Error('unavailable')
      // Some embedded browsers never answer the request, so it is given a second.
      await Promise.race([target.value.requestFullscreen(), new Promise((resolve) => setTimeout(resolve, 1000))])
      if (!native()) throw new Error('refused')
    } catch {
      setMaximised(true)
    }
  }

  return { active, toggle }
}
