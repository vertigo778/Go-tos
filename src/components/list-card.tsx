import Link from "next/link";
import type { ListCard } from "@/lib/types";
import { CoverPhoto } from "@/components/preview-tile";
import { timeAgo } from "@/lib/format";
import { DeleteListButton } from "@/components/delete-list-button";
import { categoryLabel } from "@/lib/types";

const SWATCHES = ["#17352a", "#3a2f17", "#1a2a3a", "#3a231b", "#2a2340", "#232c27"];

export function listHref(l: { slug: string; city: { slug: string } }) {
  return `/${l.city.slug}/${l.slug}`;
}

export function swatch(seed: string) {
  return SWATCHES[seed.length % SWATCHES.length];
}

export function ListCardView({ list, showCity = false, rank }: { list: ListCard; showCity?: boolean; rank?: number }) {
  const href = list.is_public ? listHref(list) : `/lists/${list.id}/edit`;
  const top = list.preview[0];
  const badge = !list.is_public ? "Draft" : rank ? `#${rank} ${list.city.slug === "many" ? "across cities" : `in ${list.city.name}`}` : showCity ? list.city.name : null;
  return (
    <Link
      href={href}
      className="group flex flex-col rounded-[var(--radius-card)] border border-line bg-paper overflow-hidden hover:shadow-[var(--shadow-card)] hover:text-ink transition-shadow"
    >
      <CoverPhoto place={top} color={swatch(list.title)} className="h-44">
        {badge && (
          <span className="absolute top-3 left-3 h-7 px-3 rounded-full bg-paper/95 text-[12px] font-bold text-ink inline-flex items-center">
            {badge}
          </span>
        )}
        {list.is_anchor ? (
          <span className="absolute top-3 right-3 h-7 px-3 rounded-full bg-gold text-on-accent text-[12px] font-bold tracking-[0.06em] uppercase inline-flex items-center">
            Canon
          </span>
        ) : (
          <span className="absolute top-3 right-3 h-7 px-3 rounded-full bg-black/65 text-[12px] font-semibold text-white inline-flex items-center">
            {categoryLabel(list.category)}
          </span>
        )}
      </CoverPhoto>
      <div className="flex flex-col gap-1.5 p-5 flex-1">
        <div className="font-display text-[22px] font-semibold leading-tight">{list.title}</div>
        {top && (
          <div className="text-sm text-ink-2 truncate">
            Top pick: <b className="font-semibold text-ink">{top.name}</b>
            {top.neighborhood ? ` · ${top.neighborhood}` : ""}
          </div>
        )}
        <div className="text-sm text-muted">
          by <b className="font-semibold text-ink-2">{list.owner.display_name}</b> · {list.entry_count}{" "}
          {list.entry_count === 1 ? "place" : "places"}
        </div>
        <div className="mt-auto pt-3 border-t border-line flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
          <span className="font-bold text-accent">▲ {list.score.toLocaleString("en-US")}</span>
          <span>
            {list.save_count.toLocaleString("en-US")} {list.save_count === 1 ? "save" : "saves"}
          </span>
          <span>Updated {timeAgo(list.updated_at)}</span>
        </div>
      </div>
    </Link>
  );
}

export function ListGrid({
  lists,
  showCity,
  empty,
  ranked = false,
  deletable = false,
}: {
  lists: ListCard[];
  showCity?: boolean;
  empty?: React.ReactNode;
  ranked?: boolean;
  /** Owner's dashboard: show a delete control on each card. */
  deletable?: boolean;
}) {
  if (lists.length === 0) return <div className="text-muted py-8">{empty ?? "No lists yet."}</div>;
  return (
    <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>
      {lists.map((l, i) =>
        deletable && !l.kind ? (
          <div key={l.id} className="relative flex flex-col">
            <ListCardView list={l} showCity={showCity} rank={ranked ? i + 1 : undefined} />
            <div className="absolute top-12 right-3">
              <DeleteListButton listId={l.id} title={l.title} />
            </div>
          </div>
        ) : (
          <ListCardView key={l.id} list={l} showCity={showCity} rank={ranked ? i + 1 : undefined} />
        ),
      )}
    </div>
  );
}
