"use client";

import { useEffect, useState } from "react";

export type PhotoInfo = { uri: string; author: string | null; authorUri: string | null };
export type PlaceExtras = { photo: PhotoInfo | null; rating: number | null; ratingCount: number | null };

const EMPTY: PlaceExtras = { photo: null, rating: null, ratingCount: null };

// One request per place per page view, shared by the list row and the map pin.
const cache = new Map<string, Promise<PlaceExtras>>();

function load(pid: string): Promise<PlaceExtras> {
  let p = cache.get(pid);
  if (!p) {
    p = fetch(`/api/places/photo?pid=${encodeURIComponent(pid)}`)
      .then((r) => (r.ok ? r.json() : EMPTY))
      .then((j: Partial<PlaceExtras>) => ({ photo: j.photo ?? null, rating: j.rating ?? null, ratingCount: j.ratingCount ?? null }))
      .catch(() => EMPTY);
    cache.set(pid, p);
  }
  return p;
}

/** Live Google photo and rating for a place (empty while loading or when there is none). */
export function usePlaceExtras(googlePlaceId: string | null | undefined): PlaceExtras {
  const [state, setState] = useState<{ pid: string; extras: PlaceExtras } | null>(null);
  useEffect(() => {
    if (!googlePlaceId) return;
    let live = true;
    load(googlePlaceId).then((extras) => live && setState({ pid: googlePlaceId, extras }));
    return () => {
      live = false;
    };
  }, [googlePlaceId]);
  return state && state.pid === googlePlaceId ? state.extras : EMPTY;
}

export function usePlacePhoto(googlePlaceId: string | null | undefined): PhotoInfo | null {
  return usePlaceExtras(googlePlaceId).photo;
}
