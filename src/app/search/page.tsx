import type { Metadata } from "next";
import Link from "next/link";
import { searchAll } from "@/lib/data";
import { Avatar } from "@/components/avatar";
import { ListGrid } from "@/components/list-card";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default async function SearchPage(props: PageProps<"/search">) {
  const sp = await props.searchParams;
  const q = (typeof sp.q === "string" ? sp.q : "").trim().slice(0, 100);
  if (!q) {
    return (
      <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
        <h1 className="font-display text-4xl font-bold mb-4">Search</h1>
        <p className="text-muted">Search for lists, places or people from the bar at the top.</p>
      </main>
    );
  }
  const r = await searchAll(q);
  const lists = [...r.lists, ...r.placeLists.filter((p) => !r.lists.some((l) => l.id === p.id))];
  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
      <h1 className="font-display text-4xl font-bold mb-8">Results for “{q}”</h1>
      {r.people.length > 0 && (
        <section className="mb-10">
          <h2 className="font-display text-2xl font-bold mb-4">People</h2>
          <div className="flex flex-wrap gap-3">
            {r.people.map((p) => (
              <Link key={p.id} href={`/u/${p.username}`} className="flex items-center gap-3 p-3 pr-5 rounded-full border border-line">
                <Avatar name={p.display_name} url={p.avatar_url} size={36} seed={p.id} />
                <span className="font-semibold">{p.display_name}</span>
                <span className="text-muted text-sm">@{p.username}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      <section>
        <h2 className="font-display text-2xl font-bold mb-4">Lists{r.places.length ? ` (including lists with ${r.places.slice(0, 2).map((p) => p.name).join(", ")})` : ""}</h2>
        <ListGrid lists={lists} showCity empty="No lists match that yet." />
      </section>
    </main>
  );
}
