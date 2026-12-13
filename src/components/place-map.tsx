"use client";

import { useEffect } from "react";
import { APIProvider, AdvancedMarker, Map, useMap } from "@vis.gl/react-google-maps";
import { MAPS_BROWSER_KEY, MAPS_MAP_ID } from "@/lib/env";

export type MapPin = { id: string; rank: number; name: string; lat: number; lng: number; dim?: boolean };

/**
 * Map of a list's places. Google Maps JS when NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
 * is set (Places content must be shown on a Google map); otherwise a simple
 * projected sketch so local dev works without keys.
 */
export function PlaceMap({
  pins,
  selected,
  onSelect,
  center,
  height = 560,
}: {
  pins: MapPin[];
  selected: string | null;
  onSelect: (id: string) => void;
  center: { lat: number; lng: number };
  height?: number;
}) {
  const sel = pins.find((p) => p.id === selected);
  return (
    <div className="relative rounded-2xl overflow-hidden border border-[#E1E3DC] bg-map" style={{ height }}>
      {MAPS_BROWSER_KEY ? (
        <APIProvider apiKey={MAPS_BROWSER_KEY}>
          <Map
            mapId={MAPS_MAP_ID}
            defaultCenter={center}
            defaultZoom={11}
            gestureHandling="cooperative"
            disableDefaultUI
            zoomControl
            style={{ width: "100%", height: "100%" }}
          >
            <FitBounds pins={pins} />
            {pins.map((p) => (
              <AdvancedMarker key={p.id} position={{ lat: p.lat, lng: p.lng }} onClick={() => onSelect(p.id)} title={p.name} zIndex={p.id === selected ? 2 : 1}>
                <PinBadge rank={p.rank} on={p.id === selected} dim={p.dim} />
              </AdvancedMarker>
            ))}
          </Map>
        </APIProvider>
      ) : (
        <SketchMap pins={pins} selected={selected} onSelect={onSelect} />
      )}
      {sel && (
        <div className="absolute left-3 bottom-3 bg-paper rounded-[10px] px-3.5 py-2.5 text-sm font-semibold shadow">
          {sel.rank}. {sel.name}
        </div>
      )}
    </div>
  );
}

function PinBadge({ rank, on, dim }: { rank: number; on: boolean; dim?: boolean }) {
  const size = on ? 44 : 32;
  return (
    <span
      className="rounded-full border-2 border-white text-white font-bold text-sm flex items-center justify-center shadow-md"
      style={{ width: size, height: size, background: on ? "#C2410C" : dim ? "#B8B4AA" : "#16181D" }}
    >
      {rank}
    </span>
  );
}

function FitBounds({ pins }: { pins: MapPin[] }) {
  const map = useMap();
  useEffect(() => {
    if (!map || pins.length === 0 || typeof google === "undefined") return;
    if (pins.length === 1) {
      map.setCenter({ lat: pins[0].lat, lng: pins[0].lng });
      map.setZoom(14);
      return;
    }
    const b = new google.maps.LatLngBounds();
    pins.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(b, 48);
  }, [map, pins]);
  return null;
}

/** Equirectangular sketch with padding; good enough to see the spread of a list. */
function SketchMap({ pins, selected, onSelect }: { pins: MapPin[]; selected: string | null; onSelect: (id: string) => void }) {
  const lats = pins.map((p) => p.lat);
  const lngs = pins.map((p) => p.lng);
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  const [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)];
  const pos = (p: MapPin) => ({
    left: `${maxLng === minLng ? 50 : 10 + ((p.lng - minLng) / (maxLng - minLng)) * 80}%`,
    top: `${maxLat === minLat ? 50 : 10 + ((maxLat - p.lat) / (maxLat - minLat)) * 80}%`,
  });
  return (
    <>
      <svg width="100%" height="100%" viewBox="0 0 380 560" preserveAspectRatio="none" aria-hidden className="absolute inset-0">
        <path d="M0 120 L380 90 M0 300 L380 330 M0 470 L380 440 M90 0 L120 560 M250 0 L230 560 M0 40 L380 220" stroke="#FFFFFF" strokeWidth="10" fill="none" />
        <path d="M0 210 C120 230 220 170 380 200" stroke="#F8E3C8" strokeWidth="14" fill="none" />
      </svg>
      {pins.map((p) => (
        <button
          key={p.id}
          onClick={() => onSelect(p.id)}
          aria-label={p.name}
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ ...pos(p), zIndex: p.id === selected ? 2 : 1 }}
        >
          <PinBadge rank={p.rank} on={p.id === selected} dim={p.dim} />
        </button>
      ))}
      <span className="absolute right-3 top-3 text-[11px] text-muted bg-paper/80 rounded px-2 py-1">Map preview (no Maps key set)</span>
    </>
  );
}
