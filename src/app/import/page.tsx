import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCities, getViewer } from "@/lib/data";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "Import from Google Maps" };

export default async function ImportPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/import");
  const cities = await getCities();
  return (
    <main className="mx-auto max-w-[640px] px-6 pt-10 pb-16">
      <h1 className="font-display text-4xl font-bold tracking-tight mb-3">Import a Google Maps list</h1>
      <p className="text-ink-2 mb-6">Google doesn&apos;t let apps read your saved lists directly, but you can export them in a couple of minutes:</p>
      <ol className="list-decimal pl-5 mb-8 text-ink-2 flex flex-col gap-2">
        <li>
          Go to <a href="https://takeout.google.com" target="_blank" rel="noopener noreferrer" className="text-accent font-semibold">Google Takeout</a>, click
          “Deselect all”, then tick only <strong>Saved</strong>.
        </li>
        <li>Create the export and download the zip when Google emails you.</li>
        <li>Unzip it. Each list is a CSV in <code className="bg-sand px-1 rounded">Takeout/Saved/</code>, such as “Want to go.csv”.</li>
        <li>Upload one here. It becomes a private draft you can edit before publishing.</li>
      </ol>
      <ImportForm cities={cities} />
    </main>
  );
}
