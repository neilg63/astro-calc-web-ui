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
  { to: '/longitudes', label: 'Longitudes', icon: 'format-list-numbered', blurb: 'Several bodies, longitude only' },
  { to: '/positions', label: 'Positions', icon: 'map-marker-multiple', blurb: 'Several bodies at once' },
  { to: '/extended-positions', label: 'Extended Positions', icon: 'table-large', blurb: 'Ecliptic, equatorial, horizontal' },
  { to: '/ascendant', label: 'Ascendant', icon: 'arrow-up-bold-circle-outline', blurb: 'The rising degree and other angles.' },
  { to: '/ascendant-timeline', label: 'Ascendant Timeline', icon: 'chart-bell-curve-cumulative', blurb: 'The rising degree over days' },
  { to: '/houses', label: 'Houses', icon: 'view-dashboard-outline', blurb: 'Cusps, any system' },
  { to: '/ayanamsha', label: 'Ayanamsha', icon: 'orbit-variant', blurb: 'Sidereal offsets' },
  { to: '/rise-set', label: 'Rise / Set', icon: 'weather-sunset-up', blurb: 'Rise, set, transit' },
  { to: '/rise-sets', label: 'Rise / Set by Day', icon: 'calendar-range', blurb: 'Day-by-day rise, set, altitude' },
  { to: '/moon-phases', label: 'Moon Phases', icon: 'moon-waning-crescent', blurb: 'New, full and between' },
  { to: '/transposed-positions', label: 'Transposed Positions', icon: 'transfer', blurb: 'Historic points in the present sky' },
  { to: '/transposed-transits', label: 'Transposed Transits', icon: 'calendar-arrow-right', blurb: 'Rise and set of historic points' },
  { to: '/stations', label: 'Stations', icon: 'swap-vertical-bold', blurb: 'Retrograde turning points' },
  { to: '/tithis', label: 'Tithis', icon: 'moon-waxing-gibbous', blurb: 'Lunar days and karanas' },
  { to: '/nakshatras', label: 'Nakshatras', icon: 'star-crescent', blurb: 'Lunar mansions and the birth star' },
  { to: '/nakshatra-timeline', label: 'Nakshatra Timeline', icon: 'star-shooting', blurb: 'When each body enters each mansion' },
  { to: '/indian-day', label: 'Indian Day', icon: 'white-balance-sunny', blurb: 'Ghati / vighati units' },
  { to: '/sphutas', label: 'Sphutas', icon: 'star-david', blurb: 'Upagrahas, special lagnas and sphutas' },
  { to: '/pheno', label: 'Phenomena', icon: 'telescope', blurb: 'Phase, magnitude, size' },
  { to: '/aspects', label: 'Aspects', icon: 'vector-triangle', blurb: 'Angles between bodies' },
  { to: '/bodies', label: 'Bodies', icon: 'earth', blurb: 'What this server knows' },
  { to: '/stars', label: 'Stars', icon: 'star-four-points-outline', blurb: 'Named fixed stars' },
  { to: '/bulk', label: 'Bulk', icon: 'database-outline', blurb: 'Charts and aspects for many records' },
]

export const ALL_LINKS: NavLink[] = [
  { to: '/', label: 'Home', icon: 'home-outline', blurb: 'Overview' },
  ...ENDPOINT_LINKS,
  { to: '/settings', label: 'Settings', icon: 'cog-outline', blurb: 'Preferences' },
]
