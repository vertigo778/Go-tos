"use client";

import { usePlacePhoto } from "@/components/use-place-photo";
import type { PreviewPlace } from "@/lib/types";

/**
 * Card thumbnail for one place: the stored photo when we have one; otherwise
 * asks /api/places/photo, which saves the photo the first time, and shows a
 * colored name tile until then (or if the place has no photo).
 */
export function PreviewTile({ place, color }: { place: PreviewPlace | undefined; color: string }) {
  const fetched = usePlacePhoto(place && !place.photoUrl ? place.googlePlaceId : null);
  const src = place?.photoUrl ?? fetched?.uri ?? null;
  return (
    <span className="relative flex-1 h-20 rounded-lg overflow-hidden" style={{ background: color }}>
      {src ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- stored place photo */}
          <img src={src} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
          <span className="absolute inset-x-0 bottom-0 px-2 pt-4 pb-1.5 text-[11px] font-semibold text-white leading-tight bg-gradient-to-t from-black/70 to-transparent truncate">
            {place?.name}
          </span>
        </>
      ) : (
        <span className="block px-2 py-1.5 text-[11px] font-semibold text-ink-2 leading-tight">{place?.name ?? ""}</span>
      )}
    </span>
  );
}

/** Big cover photo for a list card or hero: the list's first place, or a tinted panel. */
export function CoverPhoto({
  place,
  color,
  className = "",
  children,
}: {
  place: PreviewPlace | undefined;
  color: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const fetched = usePlacePhoto(place && !place.photoUrl ? place.googlePlaceId : null);
  const src = place?.photoUrl ?? fetched?.uri ?? null;
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: color }}>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- stored place photo
        <img src={src} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
      )}
      {children}
    </div>
  );
}
