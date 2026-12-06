export interface NavLink {
  to: string
  label: string
  icon: string
  blurb: string
}

export const ENDPOINT_LINKS: NavLink[] = [
  { to: '/timeline', label: 'Planet Timeline', icon: 'chart-timeline-variant', blurb: 'Planetary movements over time.' },
  { to: '/solar-system', label: 'Solar System', icon: 'orbit', blurb: 'A year of orbits around the Sun' },
  { to: '/longitude-timeline', label: 'Longitude Timeline', icon: 'table-column', blurb: 'Longitudes over time, side by side' },
  { to: '/ascendant-timeline', label: 'Ascendant Timeline', icon: 'chart-bell-curve-cumulative', blurb: 'The rising degree over days' },
  { to: '/positions', label: 'Positions', icon: 'map-marker-multiple', blurb: 'Several bodies at once, in tables and on the sky' },
  { to: '/houses', label: 'Houses and Points', icon: 'view-dashboard-outline', blurb: 'Cusps in any system, the ascendant and other points' },
  { to: '/ayanamsha', label: 'Ayanamsha', icon: 'orbit-variant', blurb: 'Sidereal offsets' },
  { to: '/rise-set', label: 'Rise and Set', icon: 'weather-sunset-up', blurb: 'Sun and Moon paths in motion, rise, set and transit, and the Indian day' },
  { to: '/moon-phases', label: 'Moon Phases and Tithis', icon: 'moon-waning-crescent', blurb: 'Phases, lunar days, karanas and the cycle in motion' },
  { to: '/transposed-positions', label: 'Transposed Positions and Transits', icon: 'transfer', blurb: 'Historic points in the present sky and their rise and set times' },
  { to: '/stations', label: 'Stations', icon: 'swap-vertical-bold', blurb: 'Retrograde turning points' },
  { to: '/nakshatras', label: 'Nakshatras', icon: 'star-crescent', blurb: 'Lunar mansions, the birth star, and when each body enters each mansion' },
  { to: '/special-angles', label: 'Special Angles', icon: 'star-david', blurb: 'Indian sphutas, upagrahas and special lagnas, and the Greek lots' },
  { to: '/pheno', label: 'Phenomena', icon: 'telescope', blurb: 'Phase, magnitude, size' },
  { to: '/aspects', label: 'Aspects', icon: 'vector-triangle', blurb: 'Angles between bodies' },
  { to: '/bodies', label: 'Bodies', icon: 'earth', blurb: 'What this server knows' },
  { to: '/stars', label: 'Stars', icon: 'star-four-points-outline', blurb: 'Named fixed stars' },
  { to: '/bulk', label: 'Bulk Calculations', icon: 'database-outline', blurb: 'Charts and aspects for many records' },
]

export const ALL_LINKS: NavLink[] = [
  { to: '/', label: 'Home', icon: 'home-outline', blurb: 'Overview' },
  ...ENDPOINT_LINKS,
  { to: '/settings', label: 'Settings', icon: 'cog-outline', blurb: 'Preferences' },
]
