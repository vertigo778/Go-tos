import type { Metadata } from "next";
import Link from "next/link";
import { getCities, getCityListCounts } from "@/lib/data";

export const metadata: Metadata = { title: "Explore cities", alternates: { canonical: "/cities" } };

export default async function CitiesPage() {
  const [all, counts] = await Promise.all([getCities(), getCityListCounts()]);
  const n = (id: string) => counts.get(id) ?? 0;
  const cities = [...all].sort((a, b) => n(b.id) - n(a.id) || Number(a.is_multi) - Number(b.is_multi) || a.name.localeCompare(b.name));
  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
      <h1 className="font-display text-4xl font-bold tracking-tight mb-8">Explore cities</h1>
      <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
        {cities.map((c) => (
          <Link key={c.id} href={`/${c.slug}`} className="p-6 rounded-[var(--radius-card)] bg-paper border border-line text-ink hover:text-ink hover:border-accent-line">
            <div className="text-sm text-accent tracking-[0.12em] uppercase text-[12px] font-semibold mb-2">{[c.region, c.country].filter(Boolean).join(", ")}</div>
            <div className="font-display text-3xl font-bold">{c.name}</div>
            <div className="text-sm text-muted mt-2">
              {n(c.id) > 0 ? `${n(c.id)} ${n(c.id) === 1 ? "list" : "lists"}` : "No lists yet. Be the first."}
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}
