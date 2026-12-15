<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import ActivityToast from './components/ActivityToast.vue'
import SettingsPanel from './components/SettingsPanel.vue'
import { ALL_LINKS } from './lib/navLinks'
import { useTheme } from './lib/theme'
import { useGeolocation } from './lib/geolocation'

const navOpen = ref(false)
const { theme, toggle: toggleTheme } = useTheme()

// The app starts from the visitor's own location, if they let the browser give it.
onMounted(useGeolocation().locateOnStart)

/** The settings overlay is open while the address ends in `#settings`, so that it can be linked to. */
const route = useRoute()
const router = useRouter()
const settingsOpen = computed({
  get: () => route.hash === '#settings',
  set: (open: boolean) => {
    router.replace({ path: route.path, query: route.query, hash: open ? '#settings' : '' })
  },
})
</script>

<template>
  <nav class="app-navbar navbar is-dark">
    <div class="app-navbar-brand navbar-brand">
      <a role="button" class="app-navbar-burger navbar-burger" :class="{ 'is-active': navOpen }" aria-label="menu" @click="navOpen = !navOpen">
        <span /><span /><span />
      </a>
      <RouterLink class="app-navbar-title navbar-item" to="/" @click="navOpen = false"><strong>AstroCalc Demo</strong></RouterLink>
      <h1 v-if="$route.name !== 'home' && $route.meta.label" class="app-navbar-page-title view-title">{{ $route.meta.label }}</h1>
    </div>
    <div class="app-navbar-tools">
    <b-tooltip class="app-settings-switch" label="Settings" position="is-left">
      <button type="button" class="app-settings-button" :class="`is-${theme}`" aria-label="Settings" aria-haspopup="dialog" :aria-expanded="settingsOpen" @click="settingsOpen = true">
        <i class="mdi mdi-cog" aria-hidden="true" />
      </button>
    </b-tooltip>
    <b-tooltip class="app-theme-switch" :label="theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'" position="is-left">
      <button type="button" class="app-theme-switch-button" :class="`is-${theme}`" :aria-label="theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'" @click="toggleTheme">
        <i class="mdi" :class="theme === 'dark' ? 'mdi-white-balance-sunny' : 'mdi-weather-night'" aria-hidden="true" />
      </button>
    </b-tooltip>
    </div>
    <div class="app-nav-menu" v-show="navOpen" @click="navOpen = false">
      <RouterLink v-for="l in ALL_LINKS" :key="l.to" class="app-nav-menu-item" :to="l.to">
        <span class="icon"><i class="mdi" :class="`mdi-${l.icon}`" /></span>
        <span>{{ l.label }}</span>
      </RouterLink>
    </div>
  </nav>
  <div v-if="navOpen" class="app-nav-backdrop" @click="navOpen = false" />
  <b-modal v-model="settingsOpen" class="settings-overlay" has-modal-card trap-focus aria-role="dialog" aria-label="Settings" aria-modal>
    <div class="modal-card settings-overlay-card">
      <header class="modal-card-head">
        <p class="modal-card-title">Settings</p>
        <button type="button" class="delete" aria-label="Close settings" @click="settingsOpen = false" />
      </header>
      <section class="modal-card-body">
        <SettingsPanel />
      </section>
    </div>
  </b-modal>
  <main class="app-main container is-fluid py-4">
    <RouterView :key="$route.path" />
  </main>
  <ActivityToast />
</template>
