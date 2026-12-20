"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { APIProvider, AdvancedMarker, ColorScheme, Map, useMap } from "@vis.gl/react-google-maps";
import { MAPS_BROWSER_KEY, MAPS_MAP_ID } from "@/lib/env";
import { CameraIcon } from "@/components/icons";
import { usePlaceExtras } from "@/components/use-place-photo";
import { priceLabel } from "@/lib/format";

export type MapPin = {
  id: string;
  rank: number;
  name: string;
  lat: number;
  lng: number;
  googlePlaceId?: string | null;
  /** Owner's own photo; shown instead of Google's. */
  photoUrl?: string | null;
  /** Owner's photos of the place (the gallery). */
  photoCount?: number;
  priceLevel?: number | null;
  dim?: boolean;
};

/**
 * Map of a list's places, filling its container. Google Maps JS when
 * NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is set (Places content must be shown on a
 * Google map); otherwise a simple projected sketch so local dev works without keys.
 * Scroll wheel zooms (gestureHandling "greedy"), like Google Maps.
 */
export function PlaceMap({
  pins,
  selected,
  hovered,
  onSelect,
  onHover,
  center,
  onAddSpot,
  onOpenPhotos,
}: {
  pins: MapPin[];
  selected: string | null;
  hovered?: string | null;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
  center: { lat: number; lng: number };
  /** Owners only: right-click (long-press on touch) drops a named custom spot. Resolves to an error message, if any. */
  onAddSpot?: (spot: { name: string; lat: number; lng: number }) => Promise<string | undefined>;
  /** Opens a place's photo gallery (camera button on the selected pin, or clicking it again). */
  onOpenPhotos?: (id: string) => void;
}) {
  const [draft, setDraft] = useState<{ lat: number; lng: number } | null>(null);
  // Where the form sits over the map, in pixels. Inputs inside Google's markers can't take focus, so the form is a plain overlay.
  const [draftPx, setDraftPx] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drop = onAddSpot ? (ll: { lat: number; lng: number }) => setDraft(ll) : undefined;
  const form = draft && onAddSpot && (
    <SpotForm
      onCancel={() => setDraft(null)}
      onSave={async (name) => {
        const err = await onAddSpot({ name, ...draft });
        if (!err) setDraft(null);
        return err;
      }}
    />
  );
  // Mouse users get Google Maps-style scroll-wheel zoom; on touch screens one
  // finger keeps scrolling the page and two fingers move the map.
  const finePointer = useSyncExternalStore(
    subscribePointer,
    () => window.matchMedia("(pointer: fine)").matches,
    () => true,
  );
  return (
    <div ref={box} className="relative w-full h-full bg-map">
      {MAPS_BROWSER_KEY ? (
        <APIProvider apiKey={MAPS_BROWSER_KEY}>
          <Map
            mapId={MAPS_MAP_ID}
            colorScheme={ColorScheme.DARK}
            defaultCenter={center}
            defaultZoom={11}
            gestureHandling={finePointer ? "greedy" : "cooperative"}
            disableDefaultUI
            zoomControl
            fullscreenControl
            clickableIcons={false}
            style={{ width: "100%", height: "100%" }}
            onContextmenu={(ev) => {
              const ll = ev.detail.latLng;
              const de = ev.domEvent as MouseEvent | TouchEvent | undefined;
              const r = box.current?.getBoundingClientRect();
              if (!drop || !ll || !r) return;
              const pt = de && "touches" in de ? (de.touches[0] ?? de.changedTouches[0]) : (de as MouseEvent | undefined);
              const x = pt ? pt.clientX - r.left : r.width / 2;
              const y = pt ? pt.clientY - r.top : r.height / 2;
              setDraftPx({ x: Math.min(Math.max(x, 130), r.width - 130), y: Math.max(y, 140) });
              drop({ lat: ll.lat, lng: ll.lng });
            }}
          >
            {draft && (
              <AdvancedMarker position={draft} zIndex={2000}>
                <span aria-hidden className="block w-3.5 h-3.5 rounded-full bg-accent border-2 border-paper shadow" />
              </AdvancedMarker>
            )}
            <FitBounds pins={pins} />
            <PanTo pins={pins} selected={selected} />
            {pins.map((p) => {
              const on = p.id === selected;
              const hot = on || p.id === hovered;
              return (
                <AdvancedMarker
                  key={p.id}
                  position={{ lat: p.lat, lng: p.lng }}
                  onClick={() => (on && onOpenPhotos ? onOpenPhotos(p.id) : onSelect(p.id))}
                  onMouseEnter={() => onHover?.(p.id)}
                  onMouseLeave={() => onHover?.(null)}
                  title={p.name}
                  zIndex={on ? 1000 : hot ? 999 : pins.length - p.rank}
                >
                  <PlacePin pin={p} on={on} hot={hot} onOpenPhotos={onOpenPhotos && (() => onOpenPhotos(p.id))} />
                </AdvancedMarker>
              );
            })}
          </Map>
        </APIProvider>
      ) : (
        <SketchMap pins={pins} selected={selected} hovered={hovered} onSelect={onSelect} onOpenPhotos={onOpenPhotos} onHover={onHover} center={center} onDrop={drop} draft={draft} form={form} />
      )}
      {MAPS_BROWSER_KEY && draft && form && draftPx && (
        <div className="absolute z-20 -translate-x-1/2 -translate-y-full" style={{ left: draftPx.x, top: draftPx.y - 14 }}>
          {form}
        </div>
      )}
      {onAddSpot && !draft && (
        <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-8 whitespace-nowrap text-[11px] text-ink-2 bg-paper/85 rounded-md px-2 py-1">
          Right-click the map (long-press on a phone) to add your own spot
        </span>
      )}
    </div>
  );
}

function subscribePointer(cb: () => void) {
  const mq = window.matchMedia("(pointer: fine)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** Photo + name pill with a pointer, like a Google Maps place label. */
export function PlacePin({ pin, on, hot, onOpenPhotos }: { pin: MapPin; on: boolean; hot: boolean; onOpenPhotos?: () => void }) {
  const extras = usePlaceExtras(pin.googlePlaceId);
  const { rating } = extras;
  const photo = pin.photoUrl ? { uri: pin.photoUrl } : extras.photo;
  const price = priceLabel(pin.priceLevel ?? null);
  // A dark outline keeps pills readable on the light map; selected turns green.
  const ring = on ? "#34C38F" : "#0B100E";
  const ringWidth = on ? 2.5 : hot ? 2 : 1.5;
  return (
    <span
      className="flex flex-col items-center"
      style={{ opacity: pin.dim && !hot ? 0.6 : 1, transition: "transform 120ms" }}
    >
      <span
        className="flex items-center gap-1.5 rounded-full bg-white shadow-md pr-3 pl-1 py-1"
        style={{ boxShadow: `0 0 0 ${ringWidth}px ${ring}, 0 2px 6px rgba(0,0,0,.3)`, transform: hot ? "scale(1.08)" : undefined }}
      >
        <span
          className="relative shrink-0 rounded-full overflow-hidden flex items-center justify-center text-white text-xs font-bold"
          style={{ width: 30, height: 30, background: on ? "#0B7A55" : "#101613" }}
        >
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived Google photo URL
            <img src={photo.uri} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            pin.rank
          )}
          {photo && (
            <span
              className="absolute -bottom-0.5 -right-0.5 rounded-full text-[9px] leading-none font-bold text-white px-1 py-0.5"
              style={{ background: on ? "#0B7A55" : "#101613" }}
            >
              {pin.rank}
            </span>
          )}
        </span>
        <span className="flex flex-col items-start text-left leading-tight min-w-0">
          <span className="text-[13px] font-semibold text-[#101613] whitespace-nowrap max-w-[160px] truncate">{pin.name}</span>
          {(rating != null || price) && (
            <span className="text-[11px] text-[#5B5F66] whitespace-nowrap">
              {rating != null && (
                <>
                  <span className="text-[#E7A008]">★</span> {rating.toFixed(1)}
                </>
              )}
              {rating != null && price && " · "}
              {price}
            </span>
          )}
        </span>
        {on && onOpenPhotos && (
          // A span, not a button: on the sketch map the whole pin is already a button.
          <span
            role="button"
            tabIndex={0}
            aria-label={`Photos of ${pin.name}`}
            title="Photos"
            onClick={(ev) => {
              ev.stopPropagation();
              onOpenPhotos();
            }}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                ev.stopPropagation();
                onOpenPhotos();
              }
            }}
            className="-mr-1.5 ml-0.5 shrink-0 inline-flex items-center gap-0.5 rounded-full bg-[#101613] text-white text-[11px] font-bold px-2 h-6 cursor-pointer hover:bg-[#0B7A55]"
          >
            <CameraIcon size={13} />
            {pin.photoCount ? pin.photoCount : null}
          </span>
        )}
      </span>
      {/* Pointer in the outline color, like a pin tip. */}
      <span aria-hidden className="w-0 h-0" style={{ borderLeft: "6px solid transparent", borderRight: "6px solid transparent", borderTop: `7px solid ${ring}`, marginTop: ringWidth - 0.5 }} />
    </span>
  );
}

function FitBounds({ pins }: { pins: MapPin[] }) {
  const map = useMap();
  const key = pins.map((p) => p.id).join(",");
  useEffect(() => {
    if (!map || pins.length === 0 || typeof google === "undefined") return;
    if (pins.length === 1) {
      map.setCenter({ lat: pins[0].lat, lng: pins[0].lng });
      map.setZoom(15);
      return;
    }
    const b = new google.maps.LatLngBounds();
    pins.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(b, { top: 80, bottom: 40, left: 60, right: 60 });
    // Only refit when the set of places changes, not on every selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

/** Keep the selected place in view without changing the user's zoom. */
function PanTo({ pins, selected }: { pins: MapPin[]; selected: string | null }) {
  const map = useMap();
  useEffect(() => {
    if (!map || !selected || typeof google === "undefined") return;
    const p = pins.find((x) => x.id === selected);
    if (!p) return;
    const bounds = map.getBounds();
    if (bounds && !bounds.contains({ lat: p.lat, lng: p.lng })) map.panTo({ lat: p.lat, lng: p.lng });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, selected]);
  return null;
}

/** Equirectangular sketch with padding; good enough to see the spread of a list. */
function SketchMap({
  pins,
  selected,
  hovered,
  onSelect,
  onHover,
  onOpenPhotos,
  center,
  onDrop,
  draft,
  form,
}: {
  onOpenPhotos?: (id: string) => void;
  pins: MapPin[];
  selected: string | null;
  hovered?: string | null;
  onSelect: (id: string) => void;
  onHover?: (id: string | null) => void;
  center: { lat: number; lng: number };
  onDrop?: (ll: { lat: number; lng: number }) => void;
  draft: { lat: number; lng: number } | null;
  form: React.ReactNode;
}) {
  const lats = pins.length ? pins.map((p) => p.lat) : [center.lat - 0.05, center.lat + 0.05];
  const lngs = pins.length ? pins.map((p) => p.lng) : [center.lng - 0.05, center.lng + 0.05];
  let [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)];
  let [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)];
  if (minLat === maxLat) [minLat, maxLat] = [minLat - 0.01, maxLat + 0.01];
  if (minLng === maxLng) [minLng, maxLng] = [minLng - 0.01, maxLng + 0.01];
  const pos = (p: { lat: number; lng: number }) => ({
    left: `${12 + ((p.lng - minLng) / (maxLng - minLng)) * 76}%`,
    top: `${14 + ((maxLat - p.lat) / (maxLat - minLat)) * 76}%`,
  });
  return (
    <div
      className="absolute inset-0"
      data-testid="sketch-map"
      onContextMenu={(ev) => {
        if (!onDrop || ev.target !== ev.currentTarget) return;
        ev.preventDefault();
        const r = ev.currentTarget.getBoundingClientRect();
        const x = ((ev.clientX - r.left) / r.width) * 100;
        const y = ((ev.clientY - r.top) / r.height) * 100;
        onDrop({ lng: minLng + ((x - 12) / 76) * (maxLng - minLng), lat: maxLat - ((y - 14) / 76) * (maxLat - minLat) });
      }}
    >
      <svg width="100%" height="100%" viewBox="0 0 380 560" preserveAspectRatio="none" aria-hidden className="absolute inset-0 pointer-events-none">
        <path d="M0 120 L380 90 M0 300 L380 330 M0 470 L380 440 M90 0 L120 560 M250 0 L230 560 M0 40 L380 220" stroke="#26302b" strokeWidth="10" fill="none" />
        <path d="M0 210 C120 230 220 170 380 200" stroke="#3a3324" strokeWidth="14" fill="none" />
      </svg>
      {pins.map((p) => (
        <button
          key={p.id}
          onClick={() => (p.id === selected && onOpenPhotos ? onOpenPhotos(p.id) : onSelect(p.id))}
          onMouseEnter={() => onHover?.(p.id)}
          onMouseLeave={() => onHover?.(null)}
          aria-label={p.name}
          className="absolute -translate-x-1/2 -translate-y-full"
          style={{ ...pos(p), zIndex: p.id === selected ? 1000 : p.id === hovered ? 999 : pins.length - p.rank }}
        >
          <PlacePin
            pin={p}
            on={p.id === selected}
            hot={p.id === selected || p.id === hovered}
            onOpenPhotos={onOpenPhotos && (() => onOpenPhotos(p.id))}
          />
        </button>
      ))}
      {draft && form && (
        <div className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center" style={{ ...pos(draft), zIndex: 2000 }}>
          {form}
          <span aria-hidden className="mt-1 w-3.5 h-3.5 rounded-full bg-accent border-2 border-paper shadow" />
        </div>
      )}
      <span className="absolute right-3 top-3 text-[11px] text-muted bg-paper/80 rounded px-2 py-1">Map preview (no Maps key set)</span>
    </div>
  );
}

/** Little card at the dropped pin: name it, then save it to the list. */
function SpotForm({ onSave, onCancel }: { onSave: (name: string) => Promise<string | undefined>; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // The right-click's own mouseup lands on the map after we mount, so focus a beat later.
  useEffect(() => {
    const t = setTimeout(() => input.current?.focus(), 80);
    return () => clearTimeout(t);
  }, []);
  const save = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    const err = await onSave(name.trim());
    setSaving(false);
    setError(err ?? null);
  };
  return (
    <div className="flex flex-col items-center" onClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
      <form
        aria-label="Add a custom spot"
        className="w-[240px] rounded-xl bg-paper border border-line-2 shadow-[var(--shadow-card)] p-2.5 flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input
          ref={input}
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
          placeholder="Name this spot"
          aria-label="Spot name"
          className="h-9 px-3 rounded-lg border border-line-2 bg-bg text-[14px] outline-none focus:border-accent"
        />
        {error && <p role="alert" className="text-[12px] text-heat">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onCancel} className="h-8 px-3 rounded-full text-[13px] font-semibold text-muted hover:text-ink">
            Cancel
          </button>
          <button disabled={!name.trim() || saving} className="h-8 px-3.5 rounded-full bg-accent text-on-accent text-[13px] font-semibold">
            {saving ? "Adding…" : "Add to list"}
          </button>
        </div>
      </form>
    </div>
  );
}
