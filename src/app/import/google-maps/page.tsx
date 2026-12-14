import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCities, getViewer } from "@/lib/data";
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
      <p className="text-ink-2 mb-4">Google doesn&apos;t let apps read your saved lists directly, but you can export them in a couple of minutes:</p>
      <ol className="list-decimal pl-5 mb-8 text-ink-2 flex flex-col gap-2">
        <li>
          Go to <a href="https://takeout.google.com" target="_blank" rel="noopener noreferrer" className="text-accent font-semibold">Google Takeout</a>, click
          &ldquo;Deselect all&rdquo;, then tick only <strong>Saved</strong>.
        </li>
        <li>Create the export and download the zip when Google emails you.</li>
        <li>Unzip it. Each list is a CSV in <code className="bg-sand px-1 rounded">Takeout/Saved/</code>, such as &ldquo;Want to go.csv&rdquo;.</li>
        <li>Upload one or all of them here. &ldquo;Favorite places&rdquo; and &ldquo;Want to go&rdquo; go into your private lists of the same names.</li>
      </ol>
      <ImportForm cities={cities} />
    </main>
  );
}
