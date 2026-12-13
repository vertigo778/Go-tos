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

function bias(city: Pick<City, "lat" | "lng" | "radius_m">) {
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
  city: Pick<City, "lat" | "lng" | "radius_m">,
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
  city: Pick<City, "lat" | "lng" | "radius_m">,
): Promise<PlaceDetails | null> {
  const data = await call<{ places?: GooglePlace[] }>("/places:searchText", {
    method: "POST",
    fieldMask: DETAIL_FIELDS.split(",").map((f) => `places.${f}`).join(","),
    body: JSON.stringify({ textQuery: query, pageSize: 1, locationBias: bias(city) }),
  });
  const first = data.places?.[0];
  return first ? toDetails(first) : null;
}

export type PlacePhoto = { uri: string; author: string | null; authorUri: string | null };
export type PlaceExtras = { photo: PlacePhoto | null; rating: number | null; ratingCount: number | null };

/**
 * Live extras for a place: first Google photo (short-lived photoUri plus the
 * author attribution Google requires us to show) and the Google rating.
 * Photo names expire and ratings are Google content, so neither is stored;
 * callers may only cache the result briefly.
 */
export async function placeExtras(googlePlaceId: string, maxWidthPx = 400): Promise<PlaceExtras> {
  const place = await call<{
    rating?: number;
    userRatingCount?: number;
    photos?: { name: string; authorAttributions?: { displayName?: string; uri?: string }[] }[];
  }>(`/places/${encodeURIComponent(googlePlaceId)}`, { method: "GET", fieldMask: "photos,rating,userRatingCount" });
  const extras: PlaceExtras = { photo: null, rating: place.rating ?? null, ratingCount: place.userRatingCount ?? null };
  const photo = place.photos?.[0];
  if (!photo) return extras;
  const media = await call<{ photoUri?: string }>(
    `/${photo.name}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`,
    { method: "GET" },
  );
  if (!media.photoUri) return extras;
  const a = photo.authorAttributions?.[0];
  extras.photo = { uri: media.photoUri, author: a?.displayName ?? null, authorUri: a?.uri ?? null };
  return extras;
}
