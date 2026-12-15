import { ref } from 'vue'
import { nearestLocality } from '../api/geotz'
import { DEFAULT_PLACE, currentPlace, usePreferencesStore } from '../stores/preferences'
import { notice, showNotice } from './activity'

/** A position up to an hour old will do. */
const MAX_AGE_MS = 60 * 60 * 1000
const TIMEOUT_MS = 20_000
/** Degrees within which a later position is the same place: about a kilometre. */
const SAME_PLACE = 0.01
const MY_LOCATION = 'My location'

const locating = ref(false)

/**
 * The visitor's own location, from the browser, which asks their leave. The place takes the
 * name and time zone of the nearest locality, with the coordinates left as they are. Until
 * that is known, or where there is none, it is "My location" in the browser's time zone.
 *
 * It is only where the app starts: a place the user chooses, or coordinates they type, is
 * never replaced by it unless they ask.
 */
export function useGeolocation() {
  const prefs = usePreferencesStore()
  const supported = 'geolocation' in navigator && window.isSecureContext

  /** Whether the location is still the one every visitor starts with. */
  const untouched = () => !prefs.place && prefs.lat === DEFAULT_PLACE.lat && prefs.lng === DEFAULT_PLACE.lng

  /** Whether the location in force was detected, and nothing has been chosen since. */
  const detected = () => currentPlace(prefs)?.detected === true

  async function nameAfterLocality(lat: number, lng: number) {
    const found = await nearestLocality(lat, lng).catch(() => null)
    const place = prefs.place
    // Another place may have been chosen meanwhile.
    if (found && place?.text === MY_LOCATION && place.lat === lat && place.lng === lng && prefs.lat === lat && prefs.lng === lng) {
      prefs.place = { ...place, ...found }
    }
  }

  function request(quiet: boolean) {
    if (!supported || locating.value) return
    locating.value = true
    notice.value = ''
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        locating.value = false
        prefs.locationAsked = true
        // A place chosen while the browser was asking stays.
        if (quiet && !untouched() && !detected()) return
        // Four decimals are about ten metres.
        const at = (value: number) => Number(value.toFixed(4))
        const [lat, lng] = [at(coords.latitude), at(coords.longitude)]
        // On a later visit, a visitor who has hardly moved keeps the location as it was.
        if (quiet && detected() && Math.abs(lat - prefs.lat) < SAME_PLACE && Math.abs(lng - prefs.lng) < SAME_PLACE) return
        // Assigned whole: an object given to `$patch` would be merged into the place before it.
        prefs.$patch((state) => {
          Object.assign(state, {
            lat,
            lng,
            alt: Math.round(coords.altitude ?? 0),
            place: { text: MY_LOCATION, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, lat, lng, detected: true },
            tzOffset: null,
            tzManual: false,
          })
        })
        nameAfterLocality(lat, lng)
      },
      (error) => {
        locating.value = false
        const refused = error.code === error.PERMISSION_DENIED
        if (refused) prefs.locationAsked = true
        if (!quiet) showNotice(refused ? 'This browser does not let the site use your location' : 'Your location could not be found')
      },
      { maximumAge: MAX_AGE_MS, timeout: TIMEOUT_MS },
    )
  }

  return {
    supported,
    locating,
    /** The button: goes by what the browser says, and tells of a failure. */
    locate: () => request(false),
    /**
     * A visit starting. The first time the browser asks the visitor, once and only while no
     * place has been chosen; later a detected location is brought up to date, without asking.
     */
    locateOnStart: async () => {
      if (!prefs.locationAsked && untouched()) return request(true)
      if (!detected()) return
      const leave = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null)
      if (leave?.state === 'granted') request(true)
    },
  }
}
