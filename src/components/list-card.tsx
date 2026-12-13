import Link from "next/link";
import type { ListCard } from "@/lib/types";
import { Avatar } from "@/components/avatar";
import { UpIcon } from "@/components/icons";

const SWATCHES = ["#FED7AA", "#FDE68A", "#BBF7D0", "#BFDBFE", "#E9D5FF", "#FBCFE8", "#D6D3CC"];

export function listHref(l: { slug: string; city: { slug: string } }) {
  return `/${l.city.slug}/${l.slug}`;
}

export function ListCardView({ list, showCity = false }: { list: ListCard; showCity?: boolean }) {
  const href = list.is_public ? listHref(list) : `/lists/${list.id}/edit`;
  return (
    <Link href={href} className="flex flex-col gap-3 p-5 rounded-2xl border border-line bg-paper hover:border-line-2 hover:text-ink">
      <div className="flex gap-1.5">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="flex-1 h-16 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-ink-2 overflow-hidden leading-tight"
            style={{ background: SWATCHES[(list.title.length + i * 3) % SWATCHES.length] }}
          >
            {list.preview[i] ?? ""}
          </span>
        ))}
      </div>
      <div className="text-xs font-bold text-accent-ink">
        {[showCity ? list.city.name : null, list.tags[0], list.is_public ? null : "Draft"].filter(Boolean).join(" · ") || "List"}
      </div>
      <div className="font-display text-xl font-bold leading-snug">{list.title}</div>
      <div className="flex items-center gap-2 text-sm text-muted mt-auto">
        <Avatar name={list.owner.display_name} url={list.owner.avatar_url} size={24} seed={list.owner_id} />
        <span className="flex-1 truncate">
          {list.owner.display_name} · {list.entry_count} {list.entry_count === 1 ? "place" : "places"}
        </span>
        <span className="font-bold text-ink inline-flex items-center gap-0.5">
          <UpIcon size={14} />
          {list.score.toLocaleString("en-US")}
        </span>
      </div>
    </Link>
  );
}

export function ListGrid({ lists, showCity, empty }: { lists: ListCard[]; showCity?: boolean; empty?: React.ReactNode }) {
  if (lists.length === 0) return <div className="text-muted py-8">{empty ?? "No lists yet."}</div>;
  return (
    <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))" }}>
      {lists.map((l) => (
        <ListCardView key={l.id} list={l} showCity={showCity} />
      ))}
    </div>
  );
}
