import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  { path: '/', name: 'home', component: () => import('../views/HomeView.vue'), meta: { label: 'Home' } },
  // Extended Positions is a tab of the Positions page, which also took the place of Longitudes.
  { path: '/longitude', redirect: '/positions' },
  { path: '/longitudes', redirect: '/positions' },
  { path: '/position', redirect: '/positions' },
  { path: '/positions', name: 'positions', component: () => import('../views/PositionsView.vue'), meta: { label: 'Positions' } },
  { path: '/extended-position', redirect: { path: '/positions', query: { tab: 'extended' } } },
  { path: '/extended-positions', redirect: { path: '/positions', query: { tab: 'extended' } } },
  { path: '/longitude-progress', redirect: '/longitude-timeline' },
  { path: '/longitude-timeline', name: 'longitude-timeline', component: () => import('../views/LongitudeTimelineView.vue'), meta: { label: 'Longitude Timeline' } },
  { path: '/progress', redirect: '/timeline' },
  { path: '/timeline', name: 'timeline', component: () => import('../views/TimelineView.vue'), meta: { label: 'Planet Timeline' } },
  { path: '/solar-system', name: 'solar-system', component: () => import('../views/SolarSystemView.vue'), meta: { label: 'Solar System' } },
  // The ascendant and the other points are a tab of the Houses page.
  { path: '/ascendant', redirect: { path: '/houses', query: { tab: 'points' } } },
  { path: '/ascendant-progress', redirect: '/ascendant-timeline' },
  { path: '/ascendant-timeline', name: 'ascendant-timeline', component: () => import('../views/AscendantTimelineView.vue'), meta: { label: 'Ascendant Timeline' } },
  // The Angles page showed the same points as Ascendant.
  { path: '/angles', redirect: { path: '/houses', query: { tab: 'points' } } },
  { path: '/houses', name: 'houses', component: () => import('../views/HousesView.vue'), meta: { label: 'Houses and Points' } },
  { path: '/ayanamsha', name: 'ayanamsha', component: () => import('../views/AyanamshaView.vue'), meta: { label: 'Ayanāṃśa Systems' } },
  { path: '/rise-set', name: 'rise-set', component: () => import('../views/RiseSetView.vue'), meta: { label: 'Rise and Set' } },
  // Rise / Set by Day and the animation of the paths are tabs of the Rise / Set page.
  { path: '/rise-sets', redirect: { path: '/rise-set', query: { tab: 'days' } } },
  { path: '/rise-set-events', redirect: '/rise-set' },
  { path: '/transposed-positions', name: 'transposed-positions', component: () => import('../views/TransposedPositionsView.vue'), meta: { label: 'Transpositions' } },
  // Transposed Transits is a tab of the Transpositions page.
  { path: '/transposed-transits', redirect: { path: '/transposed-positions', query: { tab: 'transits' } } },
  { path: '/stations', name: 'stations', component: () => import('../views/StationsView.vue'), meta: { label: 'Stations' } },
  { path: '/moon-phases', name: 'moon-phases', component: () => import('../views/MoonPhasesView.vue'), meta: { label: 'Moon Phases and Tithis' } },
  // The phases, tithis and karanas are tabs of the Moon Phases page, after the animation of the cycle.
  { path: '/tithis', redirect: { path: '/moon-phases', query: { tab: 'tithis' } } },
  { path: '/karanas', redirect: { path: '/moon-phases', query: { tab: 'karanas' } } },
  { path: '/moon-cycle', redirect: '/moon-phases' },
  { path: '/nakshatra', redirect: '/nakshatras' },
  { path: '/nakshatras', name: 'nakshatras', component: () => import('../views/NakshatrasView.vue'), meta: { label: 'Nakshatras' } },
  // The Nakshatra Timeline is a tab of the Nakshatras page.
  { path: '/nakshatra-progress', redirect: { path: '/nakshatras', query: { tab: 'timeline' } } },
  { path: '/nakshatra-timeline', redirect: { path: '/nakshatras', query: { tab: 'timeline' } } },
  // The Indian Day is a tab of the Rise and Set page.
  { path: '/indian-day', redirect: { path: '/rise-set', query: { tab: 'indian' } } },
  { path: '/solar-time', redirect: { path: '/rise-set', query: { tab: 'solar' } } },
  { path: '/special-angles', name: 'special-angles', component: () => import('../views/SpecialAnglesView.vue'), meta: { label: 'Special Angles' } },
  // The sphutas and the Greek lots are tabs of the Special Angles page.
  { path: '/sphutas', redirect: '/special-angles' },
  { path: '/greek-lots', redirect: { path: '/special-angles', query: { tab: 'lots' } } },
  { path: '/pheno', redirect: { path: '/positions', query: { tab: 'phenomena' } } },
  { path: '/phenomena', redirect: { path: '/positions', query: { tab: 'phenomena' } } },
  { path: '/aspects', name: 'aspects', component: () => import('../views/AspectsView.vue'), meta: { label: 'Aspects' } },
  { path: '/bulk', name: 'bulk', component: () => import('../views/BulkView.vue'), meta: { label: 'Bulk Calculations' } },
  { path: '/bodies', name: 'bodies', component: () => import('../views/CelestialBodiesView.vue'), meta: { label: 'Celestial Bodies' } },
  { path: '/stars', redirect: { path: '/bodies', query: { tab: 'stars' } } },
  { path: '/settings', redirect: { path: '/', hash: '#settings' } },
]

export default createRouter({
  history: createWebHistory(),
  routes,
})
