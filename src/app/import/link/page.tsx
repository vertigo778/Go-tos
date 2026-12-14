import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCities, getViewer } from "@/lib/data";
import { LinkImportForm } from "../import-form";

export const metadata: Metadata = { title: "Import from a link" };

export default async function LinkImportPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/import/link");
  const cities = await getCities();
  return (
    <main className="mx-auto max-w-[640px] px-6 pt-10 pb-16">
      <Link href="/import/google-maps" className="inline-block text-sm font-semibold text-muted mb-4">
        Importing from Google Maps instead? &rarr;
      </Link>
      <h1 className="font-display text-[44px] leading-none font-extrabold tracking-tight mb-3">Import from a link</h1>
      <p className="text-ink-2 mb-8">
        Paste a &ldquo;best of&rdquo; page, such as an Eater map or a blog&apos;s top picks. We take the place names, match them to real
        places, and make a list that links back to the original. Their write-ups and photos stay on their site.
      </p>
      <LinkImportForm cities={cities} />
    </main>
  );
}
