import type { Metadata } from "next";
import Link from "next/link";
import { getCities } from "@/lib/data";

export const metadata: Metadata = { title: "Explore cities", alternates: { canonical: "/cities" } };

export default async function CitiesPage() {
  const cities = await getCities();
  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-10 pb-16">
      <h1 className="font-display text-4xl font-bold tracking-tight mb-8">Explore cities</h1>
      <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
        {cities.map((c) => (
          <Link key={c.id} href={`/${c.slug}`} className="p-6 rounded-[var(--radius-card)] bg-[#12281e] text-white hover:text-white">
            <div className="text-sm text-[#9fe3c4] tracking-[0.12em] uppercase text-[12px] font-semibold mb-2">{[c.region, c.country].filter(Boolean).join(", ")}</div>
            <div className="font-display text-3xl font-bold">{c.name}</div>
            {!c.is_launched && <div className="text-sm text-[#D4D4D8] mt-2">Coming soon: early Keepers welcome</div>}
          </Link>
        ))}
      </div>
    </main>
  );
}
