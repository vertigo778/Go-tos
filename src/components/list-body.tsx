"use client";

import { useMemo, useState, type ReactNode } from "react";
import { PlaceMap, type MapPin } from "@/components/place-map";
import { VoteControl } from "@/components/social-buttons";
import { usePlacePhoto } from "@/components/use-place-photo";
import { placeMeta } from "@/lib/format";
import type { Entry } from "@/lib/types";

/**
 * Google Maps-style list page: list on the left, a big map on the right that
 * stays in view while the list scrolls. On small screens the map sits between
 * the list header and the places.
 */
export function ListBody({
  entries,
  entryVotes,
  center,
  header,
  footer,
}: {
  entries: Entry[];
  entryVotes: Record<string, -1 | 1>;
  center: { lat: number; lng: number };
  header: ReactNode;
  footer?: ReactNode;
}) {
  const [order, setOrder] = useState<"maker" | "community">("maker");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [showFlagged, setShowFlagged] = useState(false);

  const rankOf = useMemo(() => new Map(entries.map((e, i) => [e.id, i + 1])), [entries]);
  const live = entries.filter((e) => !e.is_flagged);
  const flagged = entries.filter((e) => e.is_flagged);
  const shown = order === "maker" ? live : [...live].sort((a, b) => b.score - a.score);

  const pins: MapPin[] = useMemo(
    () =>
      entries
        .filter((e) => e.place.lat != null && e.place.lng != null && (!e.is_flagged || showFlagged))
        .map((e) => ({
          id: e.id,
          rank: rankOf.get(e.id)!,
          name: e.place.name,
          lat: e.place.lat!,
          lng: e.place.lng!,
          googlePlaceId: e.place.google_place_id,
          dim: e.is_flagged,
        })),
    [entries, rankOf, showFlagged],
  );

  const selectFromMap = (id: string) => {
    setSelected(id);
    const flaggedPick = flagged.some((e) => e.id === id);
    if (flaggedPick) setShowFlagged(true);
    requestAnimationFrame(() =>
      document.getElementById(`entry-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
  };

  const row = (e: Entry) => (
    <EntryRow
      key={e.id}
      entry={e}
      rank={rankOf.get(e.id)!}
      on={e.id === selected}
      hot={e.id === hovered}
      vote={entryVotes[e.id] ?? 0}
      onSelect={() => setSelected(e.id)}
      onHover={(h) => setHovered(h ? e.id : null)}
    />
  );

  return (
    <div className="grid [grid-template-areas:'head'_'map'_'list'] lg:[grid-template-areas:'head_map'_'list_map'] lg:grid-cols-[minmax(420px,560px)_1fr] lg:grid-rows-[auto_1fr]">
      <div className="[grid-area:head] px-6 pt-8 pb-6 lg:pb-0 lg:pl-8 lg:pr-6">{header}</div>

      <div className="[grid-area:map] h-[50vh] lg:h-[100dvh] lg:sticky lg:top-0 lg:self-start border-y lg:border-y-0 lg:border-l border-line">
        {pins.length > 0 ? (
          <PlaceMap pins={pins} selected={selected} hovered={hovered} onSelect={selectFromMap} onHover={setHovered} center={center} />
        ) : (
          <div className="w-full h-full bg-map flex items-center justify-center text-sm text-muted">No mapped places yet</div>
        )}
      </div>

      <div className="[grid-area:list] min-w-0 px-6 lg:pl-8 lg:pr-6 pb-16">
        <div role="group" aria-label="Order" className="flex gap-2 mt-6 mb-2 text-sm">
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
        {footer}
      </div>
    </div>
  );
}

function EntryRow({
  entry: e,
  rank,
  on,
  hot,
  vote,
  onSelect,
  onHover,
}: {
  entry: Entry;
  rank: number;
  on: boolean;
  hot: boolean;
  vote: -1 | 0 | 1;
  onSelect: () => void;
  onHover: (h: boolean) => void;
}) {
  const photo = usePlacePhoto(e.place.google_place_id);
  return (
    <li
      id={`entry-${e.id}`}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onClick={(ev) => {
        if (!(ev.target as HTMLElement).closest("a,button")) onSelect();
      }}
      className={`flex gap-3.5 items-start px-3 py-4 border-b border-line rounded-xl cursor-pointer transition-colors ${on ? "bg-accent-wash" : hot ? "bg-sand/60" : ""}`}
    >
      <div className="relative shrink-0 w-[72px] h-[72px] rounded-xl overflow-hidden bg-sand flex items-center justify-center">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived Google photo URL
          <img src={photo.uri} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
        ) : (
          <span className="font-display text-2xl font-bold text-faint">{rank}</span>
        )}
        {photo && (
          <span className={`absolute top-1 left-1 min-w-5 h-5 px-1 rounded-full text-[11px] font-bold text-white flex items-center justify-center ${on ? "bg-accent" : "bg-ink"}`}>
            {rank}
          </span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div data-place-name className="text-[17px] font-bold leading-snug mb-0.5">
          {e.place.maps_uri ? (
            <a href={e.place.maps_uri} target="_blank" rel="noopener noreferrer">{e.place.name}</a>
          ) : (
            e.place.name
          )}
        </div>
        <div className="text-[13px] text-muted mb-1.5">{placeMeta(e.place) || e.place.address}</div>
        {e.note && <p className="text-[15px] leading-normal text-ink-2">{e.note}</p>}
        {photo?.author && (
          <div className="text-[11px] text-faint mt-1.5">
            Photo:{" "}
            {photo.authorUri ? (
              <a href={photo.authorUri} target="_blank" rel="noopener noreferrer" className="underline">{photo.author}</a>
            ) : (
              photo.author
            )}
          </div>
        )}
      </div>
      <VoteControl kind="entry" id={e.id} score={e.score} initial={vote} />
    </li>
  );
}
