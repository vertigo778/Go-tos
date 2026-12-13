import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCity, getCityMakers, getCityStats, getCityTags, getListCards } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { ListGrid, listHref } from "@/components/list-card";
import { compact } from "@/lib/format";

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
  const sort = sp.sort === "new" ? "new" : "top";
  const city = await getCity(slug);
  if (!city) notFound();

  const [stats, anchors, lists, tags, makers] = await Promise.all([
    getCityStats(city.id),
    getListCards({ cityId: city.id, anchor: true, limit: 1 }),
    getListCards({ cityId: city.id, tag, order: sort, limit: 30 }),
    getCityTags(city.id),
    getCityMakers(city.id),
  ]);
  const anchor = anchors[0];

  const chip = (on: boolean) =>
    `h-9 px-3.5 rounded-full text-sm font-semibold inline-flex items-center border ${on ? "bg-ink text-white border-ink hover:text-white" : "bg-paper border-line-2"}`;
  const qs = (next: { tag?: string; sort?: string }) => {
    const p = new URLSearchParams();
    if (next.tag) p.set("tag", next.tag);
    if (next.sort && next.sort !== "top") p.set("sort", next.sort);
    const s = p.toString();
    return `/${city.slug}${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-[1200px] px-6 pt-14 pb-12 flex flex-wrap gap-8 items-end">
          <div className="min-w-0" style={{ flex: "999 1 520px" }}>
            <div className="text-sm font-semibold text-[#FDBA74] mb-3">{[city.region, city.country].filter(Boolean).join(", ")}</div>
            <h1 className="font-display text-5xl md:text-7xl leading-none tracking-tighter font-bold mb-4">{city.name}</h1>
            {city.tagline && <p className="text-lg leading-normal text-[#D4D4D8] max-w-[620px]">{city.tagline}</p>}
          </div>
          <div className="flex gap-8" style={{ flex: "1 1 280px" }}>
            {[
              [stats.list_count, "lists"],
              [stats.place_count, "places"],
              [stats.maker_count, "makers"],
            ].map(([n, l]) => (
              <div key={l}>
                <div className="font-display text-[32px] font-bold">{compact(n as number)}</div>
                <div className="text-sm text-[#D4D4D8]">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
      <main className="mx-auto max-w-[1200px] px-6 pt-8 pb-16">
        {anchor && (
          <Link href={listHref(anchor)} className="flex flex-wrap gap-6 items-center p-6 rounded-2xl bg-accent-wash border border-accent-line mb-10 hover:text-ink">
            <div style={{ flex: "999 1 420px" }}>
              <div className="text-[13px] font-bold text-accent-ink mb-1.5">Start here · anchor list</div>
              <div className="font-display text-[26px] font-bold mb-1.5">{anchor.title}</div>
              <div className="text-[15px] text-ink-2">
                {anchor.entry_count} places · by {anchor.owner.display_name}
              </div>
            </div>
            <span className="h-11 px-5 rounded-full bg-ink text-white text-[15px] font-semibold inline-flex items-center">Open list</span>
          </Link>
        )}
        <div className="flex flex-wrap items-center gap-4 mb-5">
          <h2 className="font-display text-[28px] font-bold flex-1">
            {sort === "new" ? "New" : "Top"} {tag ? `${tag.toLowerCase()} lists` : "lists"} in {city.name}
          </h2>
          <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
            <Link href={qs({ sort })} className={chip(!tag)}>All</Link>
            {tags.map((t) => (
              <Link key={t} href={qs({ tag: t, sort })} className={chip(tag === t)}>
                {t}
              </Link>
            ))}
            <span className="w-px bg-line mx-1" />
            <Link href={qs({ tag, sort: sort === "top" ? "new" : "top" })} className={chip(false)}>
              {sort === "top" ? "Newest" : "Top voted"}
            </Link>
          </div>
        </div>
        <div className="mb-12">
          <ListGrid
            lists={lists}
            empty={
              <>
                No lists here yet. <Link href="/lists/new" className="text-accent font-semibold">Make the first one</Link>.
              </>
            }
          />
        </div>
        {makers.length > 0 && (
          <>
            <h2 className="font-display text-[28px] font-bold mb-5">Makers to follow in {city.name}</h2>
            <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
              {makers.map((m) => (
                <Link key={m.profile_id} href={`/u/${m.username}`} className="flex items-center gap-3 p-4 rounded-2xl border border-line hover:text-ink">
                  <Avatar name={m.display_name} url={m.avatar_url} size={48} seed={m.profile_id} />
                  <div>
                    <div className="font-semibold">{m.display_name}</div>
                    <div className="text-[13px] text-muted">
                      {m.list_count} {m.list_count === 1 ? "list" : "lists"} · {compact(m.upvotes)} upvotes
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}
