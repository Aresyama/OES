/** Returns the URL when it is an absolute http(s) address, otherwise null. */
export function safeHttpUrl(value: string | null | undefined): string | null {
  if (!value) return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}

interface Locatable {
  address: string | null
  city: string | null
  region: string | null
  postalCode: string | null
  country: string | null
  latitude: number | null
  longitude: number | null
}

/** Published address lines, without inventing any missing part. */
export function formatAddress(place: Locatable): string | null {
  const locality = [place.city, [place.region, place.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  const parts = [place.address, locality, place.country].map((p) => p?.trim()).filter(Boolean)
  return parts.length ? parts.join(', ') : null
}

const validCoordinate = (lat: number | null, lng: number | null): lat is number =>
  lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

/** Directions link from published coordinates or a published street address; null when neither exists. */
export function directionsUrl(place: Locatable): string | null {
  const destination = validCoordinate(place.latitude, place.longitude)
    ? `${place.latitude},${place.longitude}`
    : place.address
      ? formatAddress(place)
      : null
  if (!destination) return null
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`
}
