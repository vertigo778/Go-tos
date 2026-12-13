import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getListCards, getSavedListIds, getViewer } from "@/lib/data";
import { ListGrid } from "@/components/list-card";

export const metadata: Metadata = { title: "Saved lists", robots: { index: false } };

export default async function SavedPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/saved");
  const ids = await getSavedListIds(viewer.id);
  const lists = await getListCards({ ids, order: "updated", limit: 100 });
  const byCity = new Map<string, typeof lists>();
  for (const l of lists) byCity.set(l.city.name, [...(byCity.get(l.city.name) ?? []), l]);

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
      <h1 className="font-display text-4xl font-bold tracking-tight mb-8">Saved lists</h1>
      {lists.length === 0 && <p className="text-muted">Save lists for your next trip and they&apos;ll show up here, grouped by city.</p>}
      {[...byCity.entries()].map(([city, ls]) => (
        <section key={city} className="mb-10">
          <h2 className="font-display text-2xl font-bold mb-4">{city}</h2>
          <ListGrid lists={ls} />
        </section>
      ))}
    </main>
  );
}
