"use client";

import { useMemo, useState } from "react";
import { PlaceMap, type MapPin } from "@/components/place-map";
import { VoteControl } from "@/components/social-buttons";
import { placeMeta } from "@/lib/format";
import type { Entry } from "@/lib/types";

export function ListBody({
  entries,
  entryVotes,
  center,
  aside,
}: {
  entries: Entry[];
  entryVotes: Record<string, -1 | 1>;
  center: { lat: number; lng: number };
  aside?: React.ReactNode;
}) {
  const [order, setOrder] = useState<"maker" | "community">("maker");
  const [selected, setSelected] = useState<string | null>(entries[0]?.id ?? null);
  const [showFlagged, setShowFlagged] = useState(false);

  const rankOf = useMemo(() => new Map(entries.map((e, i) => [e.id, i + 1])), [entries]);
  const live = entries.filter((e) => !e.is_flagged);
  const flagged = entries.filter((e) => e.is_flagged);
  const shown = order === "maker" ? live : [...live].sort((a, b) => b.score - a.score);

  const pins: MapPin[] = entries
    .filter((e) => e.place.lat != null && e.place.lng != null)
    .map((e) => ({ id: e.id, rank: rankOf.get(e.id)!, name: e.place.name, lat: e.place.lat!, lng: e.place.lng!, dim: e.is_flagged }));

  const row = (e: Entry) => {
    const on = e.id === selected;
    return (
      <li
        key={e.id}
        id={`entry-${e.id}`}
        onMouseEnter={() => setSelected(e.id)}
        className={`flex gap-4 items-start px-3 py-5 border-b border-line rounded-xl ${on ? "bg-accent-wash" : ""}`}
      >
        <span className={`font-display text-[28px] font-bold w-10 shrink-0 ${on ? "text-accent" : "text-faint"}`}>{rankOf.get(e.id)}</span>
        <div className="flex-1 min-w-0">
          <div className="text-[19px] font-bold mb-0.5">
            {e.place.maps_uri ? (
              <a href={e.place.maps_uri} target="_blank" rel="noopener noreferrer">{e.place.name}</a>
            ) : (
              e.place.name
            )}
          </div>
          <div className="text-[13px] text-muted mb-2">{placeMeta(e.place) || e.place.address}</div>
          {e.note && <p className="text-[15px] leading-normal text-ink-2">{e.note}</p>}
        </div>
        <VoteControl kind="entry" id={e.id} score={e.score} initial={entryVotes[e.id] ?? 0} />
      </li>
    );
  };

  return (
    <div className="flex flex-wrap gap-8 items-start">
      <div className="min-w-0" style={{ flex: "999 1 560px" }}>
        <div role="group" aria-label="Order" className="flex gap-2 mb-2 text-sm">
          {(["maker", "community"] as const).map((o) => (
            <button
              key={o}
              aria-pressed={order === o}
              onClick={() => setOrder(o)}
              className={`px-3 py-1.5 rounded-full font-semibold ${order === o ? "bg-ink text-white" : "bg-sand text-ink"}`}
            >
              {o === "maker" ? "Maker's order" : "Community order"}
            </button>
          ))}
        </div>
        {entries.length === 0 ? (
          <p className="text-muted py-8">No places on this list yet.</p>
        ) : (
          <ol className="list-none p-0 m-0">{shown.map(row)}</ol>
        )}
        {flagged.length > 0 && (
          <div className="mt-6">
            <button className="text-sm font-semibold text-muted" onClick={() => setShowFlagged((s) => !s)}>
              {showFlagged ? "Hide" : "Show"} {flagged.length} {flagged.length === 1 ? "pick" : "picks"} the community voted off
            </button>
            {showFlagged && <ol className="list-none p-0 m-0 opacity-70">{flagged.map(row)}</ol>}
          </div>
        )}
      </div>
      <aside className="min-w-0 lg:sticky lg:top-6" style={{ flex: "1 1 380px" }}>
        {pins.length > 0 && (
          <PlaceMap
            pins={pins}
            selected={selected}
            center={center}
            onSelect={(id) => {
              setSelected(id);
              document.getElementById(`entry-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
            }}
          />
        )}
        {aside}
      </aside>
    </div>
  );
}
