import type { Place } from "@/lib/types";

/**
 * "Open in Google Maps" link that works in the browser and the Maps app.
 * Google's own googleMapsUri (…?cid=…) is used as is; otherwise the
 * documented search URL (query + query_place_id), or the coordinates.
 * Never "place_id:…" as a search, which the iPhone Maps app can't find.
 */
export function mapsLink(p: Pick<Place, "name" | "google_place_id" | "maps_uri" | "lat" | "lng">): string | null {
  if (p.maps_uri && !p.maps_uri.includes("place_id:")) return p.maps_uri;
  const base = "https://www.google.com/maps/search/?api=1&query=";
  if (p.google_place_id) return `${base}${encodeURIComponent(p.name)}&query_place_id=${encodeURIComponent(p.google_place_id)}`;
  if (p.lat != null && p.lng != null) return `${base}${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
  return null;
}
