import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCities, getCity, getCityListCounts, getCityMakers, getCityStats, getCityTags, getListCards } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/avatar";
import { ListGrid, listHref, swatch } from "@/components/list-card";
import { CoverPhoto } from "@/components/preview-tile";
import { compact } from "@/lib/format";
import { CATEGORIES, categoryLabel, isCategory } from "@/lib/types";

export async function generateMetadata(props: PageProps<"/[city]">): Promise<Metadata> {
  const { city: slug } = await props.params;
  const city = await getCity(slug);
  if (!city) return {};
  const { tag } = await props.searchParams;
  const t = typeof tag === "string" ? tag : null;
  return {
    title: t ? `Best ${t.toLowerCase()} in ${city.name}: community lists` : `The best of ${city.name}: community lists`,
    description: city.tagline ?? `Lists of the best places in ${city.name}, voted on by the people who know it.`,
    alternates: { canonical: t ? `/${city.slug}?tag=${encodeURIComponent(t)}` : `/${city.slug}` },
  };
}

export default async function CityPage(props: PageProps<"/[city]">) {
  const { city: slug } = await props.params;
  const sp = await props.searchParams;
  const tag = typeof sp.tag === "string" ? sp.tag : undefined;
  const cat = isCategory(sp.cat) ? sp.cat : undefined;
  const sort = sp.sort === "new" ? "new" : "top";
  const city = await getCity(slug);
  if (!city) notFound();

  const [stats, anchors, lists, tags, makers, cities, counts] = await Promise.all([
    getCityStats(city.id),
    getListCards({ cityId: city.id, anchor: true, limit: 1 }),
    getListCards({ cityId: city.id, tag, category: cat, order: sort, limit: 30 }),
    getCityTags(city.id),
    getCityMakers(city.id),
    getCities(),
    getCityListCounts(),
  ]);
  const anchor = anchors[0];
  // Cities people have actually made lists for, busiest first (plus this one).
  const active = cities
    .filter((c) => (counts.get(c.id) ?? 0) > 0 || c.id === city.id)
    .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
  const bios = await getBios(makers.map((m) => m.profile_id));
  const cover = anchor?.preview.find((p) => p.photoUrl) ?? lists.flatMap((l) => l.preview).find((p) => p.photoUrl);

  const chip = (on: boolean) =>
    `h-9 px-3.5 rounded-full text-sm font-semibold inline-flex items-center border ${on ? "bg-accent text-on-accent border-accent hover:text-on-accent" : "bg-paper border-line"}`;
  const qs = (next: { tag?: string; sort?: string; cat?: string }) => {
    const p = new URLSearchParams();
    if (next.cat) p.set("cat", next.cat);
    if (next.tag) p.set("tag", next.tag);
    if (next.sort && next.sort !== "top") p.set("sort", next.sort);
    const s = p.toString();
    return `/${city.slug}${s ? `?${s}` : ""}`;
  };

  return (
    <main className="mx-auto max-w-[1200px] px-4 sm:px-6 pt-6 pb-16">
      <CoverPhoto place={cover} color="#1d2a23" className="rounded-[24px] text-white">
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/25" />
        <div className="relative px-6 sm:px-10 pt-20 sm:pt-28 pb-8 sm:pb-10">
          <div className="text-[12px] font-bold tracking-[0.14em] uppercase text-white/80 mb-2">
            {[city.region, city.country].filter(Boolean).join(", ")}
          </div>
          <h1 className="font-display text-6xl sm:text-8xl leading-[0.95] tracking-tight font-extrabold mb-4">{city.name}</h1>
          <p className="font-display italic text-lg sm:text-[22px] leading-snug text-white/90 max-w-[640px] mb-5">
            {city.tagline ??
              "The best of the city, decided by the people who know it. Every list voted up or down, every pick on it too."}
          </p>
          <div className="text-sm sm:text-[15px] text-white/85">
            <b className="text-white">{compact(stats.list_count)}</b> lists · <b className="text-white">{compact(stats.place_count)}</b>{" "}
            places ranked · <b className="text-white">{compact(stats.maker_count)}</b> Keepers
          </div>
        </div>
      </CoverPhoto>
      {active.length > 0 && (
        <nav aria-label="Cities with lists" className="flex flex-wrap gap-2 mt-4">
          {active.map((c) => (
            <Link key={c.id} href={`/${c.slug}`} className={chip(c.id === city.id)}>
              {c.name}
              <span className={`ml-1.5 text-xs ${c.id === city.id ? "text-on-accent/70" : "text-muted"}`}>{counts.get(c.id) ?? 0}</span>
            </Link>
          ))}
          <Link href="/cities" className="h-9 px-3.5 rounded-full text-sm font-semibold inline-flex items-center text-accent">
            All cities &rarr;
          </Link>
        </nav>
      )}

      {anchor && (
        <Link
          href={listHref(anchor)}
          className="mt-8 flex flex-wrap rounded-[var(--radius-card)] border border-line bg-paper overflow-hidden hover:shadow-[var(--shadow-card)] hover:text-ink"
        >
          <CoverPhoto place={anchor.preview[0]} color={swatch(anchor.title)} className="min-h-[260px] flex-[1_1_340px]">
            <span className="sr-only">{anchor.preview[0]?.name}</span>
          </CoverPhoto>
          <div className="p-6 sm:p-8 flex flex-col gap-3" style={{ flex: "999 1 360px" }}>
            <span className="self-start h-7 px-3 rounded-full bg-gold-soft text-gold text-[12px] font-bold tracking-[0.08em] uppercase inline-flex items-center">
              The canon · anchor list
            </span>
            <div className="font-display text-[32px] sm:text-[40px] font-semibold leading-[1.08] tracking-tight">{anchor.title}</div>
            {anchor.description && <p className="text-ink-2 leading-relaxed max-w-[52ch]">{anchor.description}</p>}
            <ol className="flex flex-col gap-1.5 list-decimal pl-5 marker:text-muted">
              {anchor.preview.map((p, i) => (
                <li key={i}>
                  <span className="font-semibold text-ink">{p.name}</span>
                  {p.neighborhood && <span className="text-muted"> &mdash; {p.neighborhood}</span>}
                </li>
              ))}
            </ol>
            <div className="text-sm text-muted flex flex-wrap gap-x-4 gap-y-1 pt-1">
              <span className="font-bold text-accent">▲ {compact(anchor.score)}</span>
              <span>
                Top {Math.min(3, anchor.entry_count)} of {anchor.entry_count} shown
              </span>
              <span>{compact(anchor.save_count)} saves</span>
              <span>Maintained by {anchor.owner.display_name}</span>
            </div>
          </div>
        </Link>
      )}

      <div className="flex flex-wrap items-end gap-4 mt-12 mb-5">
        <div className="flex-1 min-w-[280px]">
          <h2 className="font-display text-[34px] font-semibold leading-tight">
            {sort === "new" ? "New" : "Top"} {tag ? `${tag.toLowerCase()} ` : cat && cat !== "mixed" ? `${categoryLabel(cat).toLowerCase()} ` : ""}lists{" "}
            {city.is_multi ? "across cities" : `in ${city.name}`}
          </h2>
          <p className="text-muted mt-1">
            {sort === "new"
              ? "Fresh from Keepers. Vote them up if they earn it."
              : "Ranked by community score. Vote on the list, then vote on every pick inside it."}
          </p>
        </div>
        <Link href={qs({ tag, cat, sort: sort === "top" ? "new" : "top" })} className={chip(false)}>
          {sort === "top" ? "Newest" : "Top voted"}
        </Link>
      </div>
      <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2 mb-3">
        <Link href={qs({ sort })} className={chip(!tag && !cat)}>All</Link>
        {CATEGORIES.map(([k, label]) => (
          <Link key={k} href={qs({ cat: k, sort })} className={chip(cat === k && !tag)}>
            {label}
          </Link>
        ))}
      </div>
      {tags.length > 0 && (
        <div role="group" aria-label="Filter by tag" className="flex flex-wrap gap-x-4 gap-y-1 mb-6 text-sm">
          {tags.map((t) => (
            <Link key={t} href={qs({ tag: t, cat, sort })} className={tag === t ? "font-bold text-accent" : "text-muted"}>
              #{t}
            </Link>
          ))}
        </div>
      )}
      <div className="mb-14">
        <ListGrid
          lists={lists}
          ranked={sort === "top" && !tag && !cat}
          empty={
            <>
              No lists here yet. <Link href="/lists/new" className="text-accent font-semibold">Make the first one</Link>.
            </>
          }
        />
      </div>
      {makers.length > 0 && (
        <>
          <h2 className="font-display text-[34px] font-semibold leading-tight">Top Keepers {city.is_multi ? "across cities" : `in ${city.name}`}</h2>
          <p className="text-muted mt-1 mb-5">Reputation is a track record: votes earned, and how many of their picks survive the community.</p>
          <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
            {makers.map((m) => (
              <Link
                key={m.profile_id}
                href={`/u/${m.username}`}
                className="flex flex-col gap-3 p-5 rounded-[var(--radius-card)] border border-line bg-paper hover:shadow-[var(--shadow-card)] hover:text-ink"
              >
                <div className="flex items-center gap-3">
                  <Avatar name={m.display_name} url={m.avatar_url} size={48} seed={m.profile_id} />
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{m.display_name}</div>
                    <div className="text-[13px] text-muted">@{m.username}</div>
                  </div>
                </div>
                {bios.get(m.profile_id) && <p className="text-sm text-ink-2 line-clamp-2">{bios.get(m.profile_id)}</p>}
                <div className="text-[13px] text-muted mt-auto">
                  <b className="text-accent">▲ {compact(m.upvotes)}</b> earned · {m.list_count} {m.list_count === 1 ? "list" : "lists"}
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

async function getBios(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, bio").in("id", ids);
  return new Map((data ?? []).filter((p) => p.bio).map((p) => [p.id as string, p.bio as string]));
}
