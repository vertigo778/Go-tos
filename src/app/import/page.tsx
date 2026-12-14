import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCities, getViewer } from "@/lib/data";
import { ImportForm, LinkImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import a list" };

export default async function ImportPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/import");
  const cities = await getCities();
  return (
    <main className="mx-auto max-w-[640px] px-6 pt-10 pb-16">
      <h1 className="font-display text-[44px] leading-none font-extrabold tracking-tight mb-3">Import a list</h1>
      <p className="font-display italic text-lg text-ink-2 mb-10">Start from a list you already trust, then make it yours.</p>

      <section aria-labelledby="link-h" className="mb-12">
        <h2 id="link-h" className="font-display text-[28px] font-semibold mb-2">From a link</h2>
        <p className="text-ink-2 mb-5">
          Paste a &ldquo;best of&rdquo; page, such as an Eater map or a blog&apos;s top picks. We take the place names, match them to
          real places, and make a private draft that links back to the original. Their write-ups and photos stay on their site.
        </p>
        <LinkImportForm cities={cities} />
      </section>

      <section aria-labelledby="gmaps-h">
        <h2 id="gmaps-h" className="font-display text-[28px] font-semibold mb-2">From Google Maps</h2>
        <p className="text-ink-2 mb-4">Google doesn&apos;t let apps read your saved lists directly, but you can export them in a couple of minutes:</p>
        <ol className="list-decimal pl-5 mb-6 text-ink-2 flex flex-col gap-2">
          <li>
            Go to <a href="https://takeout.google.com" target="_blank" rel="noopener noreferrer" className="text-accent font-semibold">Google Takeout</a>, click
            &ldquo;Deselect all&rdquo;, then tick only <strong>Saved</strong>.
          </li>
          <li>Create the export and download the zip when Google emails you.</li>
          <li>Unzip it. Each list is a CSV in <code className="bg-sand px-1 rounded">Takeout/Saved/</code>, such as &ldquo;Want to go.csv&rdquo;.</li>
          <li>Upload one or all of them here. Each becomes a private draft you can edit before publishing.</li>
        </ol>
        <ImportForm cities={cities} />
      </section>
    </main>
  );
}
