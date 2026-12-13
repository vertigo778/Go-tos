"use client";

import { useEffect, useState } from "react";

export type PhotoInfo = { uri: string; author: string | null; authorUri: string | null };

// One request per place per page view, shared by the list row and the map pin.
const cache = new Map<string, Promise<PhotoInfo | null>>();

function load(pid: string): Promise<PhotoInfo | null> {
  let p = cache.get(pid);
  if (!p) {
    p = fetch(`/api/places/photo?pid=${encodeURIComponent(pid)}`)
      .then((r) => (r.ok ? r.json() : { photo: null }))
      .then((j: { photo: PhotoInfo | null }) => j.photo)
      .catch(() => null);
    cache.set(pid, p);
  }
  return p;
}

/** Google photo for a place, or null while loading / when there is none. */
export function usePlacePhoto(googlePlaceId: string | null | undefined): PhotoInfo | null {
  const [state, setState] = useState<{ pid: string; photo: PhotoInfo | null } | null>(null);
  useEffect(() => {
    if (!googlePlaceId) return;
    let live = true;
    load(googlePlaceId).then((photo) => live && setState({ pid: googlePlaceId, photo }));
    return () => {
      live = false;
    };
  }, [googlePlaceId]);
  return state && state.pid === googlePlaceId ? state.photo : null;
}
