"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { addCustomSpot, removeEntry, reorderEntries } from "@/app/actions";
import { NoteField } from "@/components/entry-editor";
import { DownIcon, UpIcon } from "@/components/icons";
import { PlaceMap, type MapPin } from "@/components/place-map";
import { PlacePicker } from "@/components/place-picker";
import { PlaceSaveButtons, VoteControl } from "@/components/social-buttons";
import { usePlaceExtras } from "@/components/use-place-photo";
import { priceLabel } from "@/lib/format";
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
  owner,
  myPlaces,
}: {
  entries: Entry[];
  /** Viewer's Favorites / Want to Go place ids; null when signed out. */
  myPlaces: { favorites: string[]; want_to_go: string[] } | null;
  entryVotes: Record<string, -1 | 1>;
  center: { lat: number; lng: number };
  header: ReactNode;
  footer?: ReactNode;
  /** Set when the viewer owns the list: edits happen right on the page. */
  owner?: { listId: string; cityId: string; cityName: string };
}) {
  const [order, setOrder] = useState<"maker" | "community">("maker");
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [showFlagged, setShowFlagged] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [, start] = useTransition();
  // Owner edits update this right away; the server's copy replaces it on refresh.
  const [items, setItems] = useState(entries);
  const [source, setSource] = useState(entries);
  if (source !== entries) {
    setSource(entries);
    setItems(entries);
  }

  const rankOf = useMemo(() => new Map(items.map((e, i) => [e.id, i + 1])), [items]);
  const live = items.filter((e) => !e.is_flagged);
  const flagged = items.filter((e) => e.is_flagged);
  const shown = order === "maker" ? live : [...live].sort((a, b) => b.score - a.score);

  const pins: MapPin[] = useMemo(
    () =>
      items
        .filter((e) => e.place.lat != null && e.place.lng != null && (!e.is_flagged || showFlagged))
        .map((e) => ({
          id: e.id,
          rank: rankOf.get(e.id)!,
          name: e.place.name,
          lat: e.place.lat!,
          lng: e.place.lng!,
          googlePlaceId: e.place.google_place_id,
          priceLevel: e.place.price_level,
          dim: e.is_flagged,
        })),
    [items, rankOf, showFlagged],
  );

  const selectFromMap = (id: string) => {
    setSelected(id);
    const flaggedPick = flagged.some((e) => e.id === id);
    if (flaggedPick) setShowFlagged(true);
    requestAnimationFrame(() =>
      document.getElementById(`entry-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
  };

  const editable = !!owner && order === "maker";

  const move = (id: string, d: -1 | 1) => {
    if (!owner) return;
    const i = items.findIndex((x) => x.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
    start(async () => {
      const res = await reorderEntries(owner.listId, next.map((x) => x.id));
      setEditError(res.error ?? null);
    });
  };

  const remove = (id: string) => {
    if (!owner) return;
    setItems(items.filter((x) => x.id !== id));
    if (selected === id) setSelected(null);
    start(async () => {
      const res = await removeEntry(id, owner.listId);
      setEditError(res.error ?? null);
    });
  };

  const row = (e: Entry) => (
    <EntryRow
      key={e.id}
      entry={e}
      rank={rankOf.get(e.id)!}
      on={e.id === selected}
      hot={e.id === hovered}
      vote={entryVotes[e.id] ?? 0}
      saved={{ favorites: !!myPlaces?.favorites.includes(e.place.id), want_to_go: !!myPlaces?.want_to_go.includes(e.place.id) }}
      signedIn={!!myPlaces}
      onSelect={() => setSelected(e.id)}
      onHover={(h) => setHovered(h ? e.id : null)}
      edit={
        owner
          ? {
              canMove: editable,
              first: rankOf.get(e.id) === 1,
              last: rankOf.get(e.id) === items.length,
              onMove: (d) => move(e.id, d),
              onRemove: () => remove(e.id),
            }
          : undefined
      }
    />
  );

  return (
    <div className="grid [grid-template-areas:'head'_'map'_'list'] lg:[grid-template-areas:'head_map'_'list_map'] lg:grid-cols-[minmax(400px,520px)_1fr] lg:grid-rows-[auto_1fr]">
      <div className="[grid-area:head] px-5 pt-5 pb-4 lg:pb-0 lg:pl-6 lg:pr-5">{header}</div>

      <div className="[grid-area:map] relative h-[50vh] lg:h-[calc(100dvh-var(--header-h))] lg:sticky lg:top-[var(--header-h)] lg:self-start border-y lg:border-y-0 lg:border-l border-line">
        {owner && (
          <div className="absolute z-10 top-3 left-3 right-14 max-w-[400px]">
            <PlacePicker
              listId={owner.listId}
              cityId={owner.cityId}
              cityName={owner.cityName}
              variant="map"
              onAdded={(id) => {
                setOrder("maker");
                setSelected(id);
                setTimeout(() => document.getElementById(`entry-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 400);
              }}
            />
          </div>
        )}
        {pins.length > 0 || owner ? (
          <PlaceMap
            pins={pins}
            selected={selected}
            hovered={hovered}
            onSelect={selectFromMap}
            onHover={setHovered}
            center={center}
            onAddSpot={
              owner
                ? async (spot) => {
                    const res = await addCustomSpot(owner.listId, spot);
                    if (res.error) return res.error;
                    setOrder("maker");
                    if (res.entryId) {
                      setSelected(res.entryId);
                      const id = res.entryId;
                      setTimeout(() => document.getElementById(`entry-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 400);
                    }
                    return undefined;
                  }
                : undefined
            }
          />
        ) : (
          <div className="w-full h-full bg-map flex items-center justify-center text-sm text-muted">No mapped places yet</div>
        )}
      </div>

      <div className="[grid-area:list] min-w-0 px-3 lg:pl-4 lg:pr-3 pb-16">
        <div role="group" aria-label="Order" className="flex gap-1.5 mt-3 mb-1 px-2 text-[13px]">
          {(["maker", "community"] as const).map((o) => (
            <button
              key={o}
              aria-pressed={order === o}
              onClick={() => setOrder(o)}
              className={`px-3 py-1 rounded-full font-semibold border ${order === o ? "bg-accent-soft text-accent-ink border-accent-line" : "bg-paper text-ink-2 border-line"}`}
            >
              {o === "maker" ? "Owner's order" : "Ranked by votes"}
            </button>
          ))}
        </div>
        {editError && <p role="alert" className="text-accent text-sm mb-2">{editError}</p>}
        {items.length === 0 ? (
          <p className="text-muted py-8">{owner ? "No places yet. Search on the map to add your first pick." : "No places on this list yet."}</p>
        ) : (
          <ol className="list-none p-0 m-0">{shown.map(row)}</ol>
        )}
        {flagged.length > 0 && (
          <div className="mt-6">
            <button className="text-sm font-semibold text-muted" onClick={() => setShowFlagged((s) => !s)}>
              {showFlagged ? "Hide" : "Show"} {flagged.length} {flagged.length === 1 ? "pick" : "picks"} the community voted off
            </button>
            {showFlagged && <ol className="list-none p-0 m-0">{flagged.map(row)}</ol>}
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
  saved,
  signedIn,
  onSelect,
  onHover,
  edit,
}: {
  entry: Entry;
  rank: number;
  on: boolean;
  hot: boolean;
  vote: -1 | 0 | 1;
  saved: { favorites: boolean; want_to_go: boolean };
  signedIn: boolean;
  onSelect: () => void;
  onHover: (h: boolean) => void;
  edit?: { canMove: boolean; first: boolean; last: boolean; onMove: (d: -1 | 1) => void; onRemove: () => void };
}) {
  const { photo, rating, ratingCount } = usePlaceExtras(e.place.google_place_id);
  const votes = e.upvotes + e.downvotes;
  const keeperPct = votes >= 3 ? Math.round((e.upvotes / votes) * 100) : null;
  const meta = [e.place.primary_type, priceLabel(e.place.price_level)].filter(Boolean).join(" · ");
  return (
    <li
      id={`entry-${e.id}`}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onClick={(ev) => {
        if (!(ev.target as HTMLElement).closest("a,button,input,textarea")) onSelect();
      }}
      className={`flex gap-3 items-start px-2 py-3 border-b border-line rounded-lg cursor-pointer transition-colors ${on ? "bg-accent-wash" : hot ? "bg-sand/70" : ""}`}
    >
      <span className={`font-display text-[22px] leading-none font-extrabold w-6 shrink-0 text-center pt-1 ${e.is_flagged ? "text-faint line-through" : "text-accent"}`}>
        {rank}
      </span>
      <div className={`shrink-0 w-14 h-14 rounded-lg overflow-hidden bg-sand ${e.is_flagged ? "grayscale opacity-60" : ""}`}>
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element -- stored place photo
          <img src={photo.uri} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" loading="lazy" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div data-place-name className={`font-display text-[18px] font-semibold leading-snug truncate ${e.is_flagged ? "text-muted" : ""}`}>
          {e.place.maps_uri ? (
            <a href={e.place.maps_uri} target="_blank" rel="noopener noreferrer">{e.place.name}</a>
          ) : (
            e.place.name
          )}
        </div>
        <div className="text-[12.5px] text-muted truncate">
          {e.place.neighborhood && <span className="text-ink-2">{e.place.neighborhood}</span>}
          {e.place.neighborhood && (rating != null || meta) && " · "}
          {rating != null && (
            <span title="Google rating">
              <span className="text-gold">★</span> <span className="text-ink-2">{rating.toFixed(1)}</span>
              {ratingCount != null && ` (${ratingCount.toLocaleString()})`}
              {meta && " · "}
            </span>
          )}
          {meta}
        </div>
        {edit ? (
          <div className="mt-1.5">
            <NoteField entryId={e.id} initial={e.note ?? ""} inline />
          </div>
        ) : (
          e.note && <p className="mt-1 font-display italic text-[15px] leading-snug text-ink-2">&ldquo;{e.note}&rdquo;</p>
        )}
        {e.is_flagged && (
          <p className="mt-1.5 text-[12px] rounded-md bg-heat-soft text-heat px-2.5 py-1.5">
            Voted off by Keepers: {e.downvotes.toLocaleString()} downvotes against {e.upvotes.toLocaleString()}. It stays visible so the
            record stands.
          </p>
        )}
        <div className="mt-1.5 flex items-center gap-2 min-w-0">
          <PlaceSaveButtons placeId={e.place.id} placeName={e.place.name} initial={saved} signedIn={signedIn} />
          {!e.is_flagged && keeperPct != null && (
            <span className="text-[12px] font-semibold text-accent whitespace-nowrap">{keeperPct}% say it&apos;s a keeper</span>
          )}
          {photo?.author && (
            <span className="ml-auto text-[10.5px] text-faint truncate">
              Photo:{" "}
              {photo.authorUri ? (
                <a href={photo.authorUri} target="_blank" rel="noopener noreferrer" className="underline">{photo.author}</a>
              ) : (
                photo.author
              )}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-col items-end gap-1 shrink-0">
        <VoteControl kind="entry" id={e.id} score={e.score} initial={vote} />
        {edit && (
          <div className="flex items-center gap-0.5 mt-1">
            {edit.canMove && (
              <>
                <button aria-label={`Move ${e.place.name} up`} disabled={edit.first} onClick={() => edit.onMove(-1)} className="w-7 h-7 rounded-md hover:bg-sand flex items-center justify-center disabled:opacity-30">
                  <UpIcon size={15} />
                </button>
                <button aria-label={`Move ${e.place.name} down`} disabled={edit.last} onClick={() => edit.onMove(1)} className="w-7 h-7 rounded-md hover:bg-sand flex items-center justify-center disabled:opacity-30">
                  <DownIcon size={15} />
                </button>
              </>
            )}
            <button aria-label={`Remove ${e.place.name}`} onClick={edit.onRemove} className="w-7 h-7 rounded-md hover:bg-sand text-muted hover:text-accent flex items-center justify-center text-lg leading-none">
              ×
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
