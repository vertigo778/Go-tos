import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCities, getViewer } from "@/lib/data";
import { MAPS_ADDON_URL } from "@/lib/env";
import { ImportForm } from "../import-form";

export const metadata: Metadata = { title: "Import from Google Maps" };

export default async function GoogleMapsImportPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/import/google-maps");
  const cities = await getCities();
  return (
    <main className="mx-auto max-w-[640px] px-6 pt-10 pb-16">
      <Link href="/import/link" className="inline-block text-sm font-semibold text-muted mb-4">
        Importing from a web page instead? &rarr;
      </Link>
      <h1 className="font-display text-[44px] leading-none font-extrabold tracking-tight mb-3">Import from Google Maps</h1>
      <p className="text-ink-2 mb-8">Bring over the places you&apos;ve already saved. Lists stay private unless you choose otherwise.</p>
      <ImportForm cities={cities} addonUrl={MAPS_ADDON_URL} />
    </main>
  );
}
