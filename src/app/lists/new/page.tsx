import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createList } from "@/app/actions";
import { getCities, getViewer } from "@/lib/data";
import { ListFields } from "@/components/list-fields";

export const metadata: Metadata = { title: "New list", robots: { index: false } };

export default async function NewListPage() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/lists/new");
  const cities = await getCities();
  return (
    <main className="mx-auto max-w-[560px] px-6 pt-10 pb-16">
      <h1 className="font-display text-4xl font-bold tracking-tight mb-2">New list</h1>
      <p className="text-ink-2 mb-8">
        Start with a title and a city; you&apos;ll add places next. Already have one?{" "}
        <Link href="/import/google-maps" className="text-accent font-semibold">Import from Google Maps</Link> or{" "}
        <Link href="/import/link" className="text-accent font-semibold">from a link</Link>.
      </p>
      <ListFields action={createList} cities={cities} submitLabel="Create and add places" />
    </main>
  );
}
