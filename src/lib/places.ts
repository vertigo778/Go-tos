import "server-only";
import type { City, PlaceSuggestion } from "@/lib/types";

/**
 * Google Places API (New), server side only. Key: GOOGLE_PLACES_API_KEY
 * (restrict it to the Places API (New); never expose it to the browser).
 *
 * Caching rules we follow:
 * - place_id is stored indefinitely.
 * - Every other Google field (name, address, location, type, price) is a cache
 *   that /api/cron/refresh-places refreshes before it is 30 days old.
 */
const BASE = "https://places.googleapis.com/v1";
const KEY = () => process.env.GOOGLE_PLACES_API_KEY ?? "";

export const placesEnabled = () => KEY() !== "";

const DETAIL_FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "location",
  "primaryTypeDisplayName",
  "priceLevel",
  "addressComponents",
  "googleMapsUri",
].join(",");

type GoogleText = { text: string; languageCode?: string };
type GooglePlace = {
  id: string;
  displayName?: GoogleText;
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  primaryTypeDisplayName?: GoogleText;
  priceLevel?: string;
  addressComponents?: { longText: string; shortText: string; types: string[] }[];
  googleMapsUri?: string;
};

export type PlaceDetails = {
  google_place_id: string;
  name: string;
  address: string | null;
  neighborhood: string | null;
  primary_type: string | null;
  price_level: number | null;
  lat: number | null;
  lng: number | null;
  maps_uri: string | null;
};

const PRICE: Record<string, number> = {
  PRICE_LEVEL_FREE: 0,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

/** Search bias around a city. The "Many cities" bucket has no center, so no bias. */
function bias(city: Pick<City, "lat" | "lng" | "radius_m"> & { is_multi?: boolean }) {
  if (city.is_multi) return undefined;
  return {
    circle: {
      center: { latitude: city.lat, longitude: city.lng },
      radius: Math.min(city.radius_m, 50000),
    },
  };
}

async function call<T>(path: string, init: RequestInit & { fieldMask?: string }): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": KEY(),
      ...(init.fieldMask ? { "X-Goog-FieldMask": init.fieldMask } : {}),
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Places API ${res.status}: ${body.slice(0, 300)}`);
  }
  return (await res.json()) as T;
}

export function toDetails(p: GooglePlace): PlaceDetails {
  const hood =
    p.addressComponents?.find((c) => c.types.includes("neighborhood"))?.longText ??
    p.addressComponents?.find((c) => c.types.includes("sublocality"))?.longText ??
    p.addressComponents?.find((c) => c.types.includes("locality"))?.longText ??
    null;
  return {
    google_place_id: p.id,
    name: p.displayName?.text ?? "Unnamed place",
    address: p.formattedAddress ?? null,
    neighborhood: hood,
    primary_type: p.primaryTypeDisplayName?.text ?? null,
    price_level: p.priceLevel && p.priceLevel in PRICE ? PRICE[p.priceLevel] : null,
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    maps_uri: p.googleMapsUri ?? null,
  };
}

export async function autocomplete(
  input: string,
  city: Pick<City, "lat" | "lng" | "radius_m"> & { is_multi?: boolean },
  sessionToken: string,
): Promise<PlaceSuggestion[]> {
  type Res = {
    suggestions?: {
      placePrediction?: {
        placeId: string;
        structuredFormat?: { mainText?: GoogleText; secondaryText?: GoogleText };
        text?: GoogleText;
      };
    }[];
  };
  const data = await call<Res>("/places:autocomplete", {
    method: "POST",
    body: JSON.stringify({ input, sessionToken, locationBias: bias(city) }),
  });
  return (data.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => ({
      id: p.placeId,
      source: "google" as const,
      name: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "",
      secondary: p.structuredFormat?.secondaryText?.text ?? "",
    }));
}

export async function placeDetails(placeId: string, sessionToken?: string): Promise<PlaceDetails> {
  const qs = sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : "";
  const p = await call<GooglePlace>(`/places/${encodeURIComponent(placeId)}${qs}`, {
    method: "GET",
    fieldMask: DETAIL_FIELDS,
  });
  return toDetails(p);
}

/** Best match for a free-text query near a city (used by the Takeout import). */
export async function searchText(
  query: string,
  city: Pick<City, "lat" | "lng" | "radius_m"> & { is_multi?: boolean },
): Promise<PlaceDetails | null> {
  const data = await call<{ places?: GooglePlace[] }>("/places:searchText", {
    method: "POST",
    fieldMask: DETAIL_FIELDS.split(",").map((f) => `places.${f}`).join(","),
    body: JSON.stringify({ textQuery: query, pageSize: 1, locationBias: bias(city) }),
  });
  const first = data.places?.[0];
  return first ? toDetails(first) : null;
}

export type PlaceMediaInfo = {
  photoName: string | null;
  author: string | null;
  authorUri: string | null;
  rating: number | null;
  ratingCount: number | null;
};

/** Google rating, and optionally the first photo's name and attribution, for a place. */
export async function placeMediaInfo(googlePlaceId: string, withPhoto: boolean): Promise<PlaceMediaInfo> {
  const place = await call<{
    rating?: number;
    userRatingCount?: number;
    photos?: { name: string; authorAttributions?: { displayName?: string; uri?: string }[] }[];
  }>(`/places/${encodeURIComponent(googlePlaceId)}`, {
    method: "GET",
    fieldMask: withPhoto ? "photos,rating,userRatingCount" : "rating,userRatingCount",
  });
  const photo = place.photos?.[0];
  const a = photo?.authorAttributions?.[0];
  return {
    photoName: photo?.name ?? null,
    author: a?.displayName ?? null,
    authorUri: a?.uri ?? null,
    rating: place.rating ?? null,
    ratingCount: place.userRatingCount ?? null,
  };
}

/** Download a place photo's bytes (one Place Photo call). */
export async function downloadPlacePhoto(photoName: string, maxWidthPx = 480): Promise<{ bytes: ArrayBuffer; type: string }> {
  const media = await call<{ photoUri?: string }>(`/${photoName}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`, {
    method: "GET",
  });
  if (!media.photoUri) throw new Error("Place photo has no URI");
  const res = await fetch(media.photoUri, { cache: "no-store" });
  if (!res.ok) throw new Error(`Photo download ${res.status}`);
  const type = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0];
  return { bytes: await res.arrayBuffer(), type };
}
