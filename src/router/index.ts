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
  { path: '/ayanamsha', name: 'ayanamsha', component: () => import('../views/AyanamshaView.vue'), meta: { label: 'Ayanamsha' } },
  { path: '/rise-set', name: 'rise-set', component: () => import('../views/RiseSetView.vue'), meta: { label: 'Rise / Set' } },
  { path: '/rise-sets', name: 'rise-sets', component: () => import('../views/RiseSetsView.vue'), meta: { label: 'Rise / Set by Day' } },
  { path: '/transposed-positions', name: 'transposed-positions', component: () => import('../views/TransposedPositionsView.vue'), meta: { label: 'Transposed Positions' } },
  { path: '/transposed-transits', name: 'transposed-transits', component: () => import('../views/TransposedTransitsView.vue'), meta: { label: 'Transposed Transits' } },
  { path: '/stations', name: 'stations', component: () => import('../views/StationsView.vue'), meta: { label: 'Stations' } },
  { path: '/moon-phases', name: 'moon-phases', component: () => import('../views/MoonPhasesView.vue'), meta: { label: 'Moon Phases and Tithis' } },
  // Tithis, karanas and the animation of the cycle are tabs of the Moon Phases page.
  { path: '/tithis', redirect: { path: '/moon-phases', query: { tab: 'tithis' } } },
  { path: '/karanas', redirect: { path: '/moon-phases', query: { tab: 'karanas' } } },
  { path: '/moon-cycle', redirect: { path: '/moon-phases', query: { tab: 'cycle' } } },
  { path: '/nakshatra', redirect: '/nakshatras' },
  { path: '/nakshatras', name: 'nakshatras', component: () => import('../views/NakshatrasView.vue'), meta: { label: 'Nakshatras' } },
  { path: '/nakshatra-progress', redirect: '/nakshatra-timeline' },
  { path: '/nakshatra-timeline', name: 'nakshatra-timeline', component: () => import('../views/NakshatraTimelineView.vue'), meta: { label: 'Nakshatra Timeline' } },
  { path: '/indian-day', name: 'indian-day', component: () => import('../views/IndianDayView.vue'), meta: { label: 'Indian Day' } },
  { path: '/sphutas', name: 'sphutas', component: () => import('../views/SphutasView.vue'), meta: { label: 'Sphutas' } },
  { path: '/pheno', name: 'pheno', component: () => import('../views/PhenoView.vue'), meta: { label: 'Phenomena' } },
  { path: '/aspects', name: 'aspects', component: () => import('../views/AspectsView.vue'), meta: { label: 'Aspects' } },
  { path: '/bulk', name: 'bulk', component: () => import('../views/BulkView.vue'), meta: { label: 'Bulk' } },
  { path: '/bodies', name: 'bodies', component: () => import('../views/BodiesView.vue'), meta: { label: 'Bodies' } },
  { path: '/stars', name: 'stars', component: () => import('../views/StarsView.vue'), meta: { label: 'Named Stars' } },
  { path: '/settings', name: 'settings', component: () => import('../views/SettingsView.vue'), meta: { label: 'Settings' } },
]

export default createRouter({
  history: createWebHistory(),
  routes,
})
