import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/data";

export const metadata: Metadata = { title: "Import a list" };

/** Chooser between the two import paths. */
export default async function ImportPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/import");
  const card =
    "flex flex-col gap-2 p-6 rounded-[var(--radius-card)] border border-line bg-paper hover:shadow-[var(--shadow-card)] hover:text-ink";
  return (
    <main className="mx-auto max-w-[760px] px-6 pt-10 pb-16">
      <h1 className="font-display text-[44px] leading-none font-extrabold tracking-tight mb-3">Import a list</h1>
      <p className="font-display italic text-lg text-ink-2 mb-8">Start from a list you already trust, then make it yours.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/import/link" className={card}>
          <span className="font-display text-[26px] font-semibold">From a link</span>
          <span className="text-ink-2">Paste a &ldquo;best of&rdquo; page, like an Eater map. We match its places and link back to it.</span>
        </Link>
        <Link href="/import/google-maps" className={card}>
          <span className="font-display text-[26px] font-semibold">From Google Maps</span>
          <span className="text-ink-2">Upload your saved lists from Google Takeout, including Favorites and Want to go.</span>
        </Link>
      </div>
    </main>
  );
}
