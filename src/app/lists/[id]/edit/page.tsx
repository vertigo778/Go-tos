import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { updateList } from "@/app/actions";
import { getCities, getListById, getViewer } from "@/lib/data";
import { EntryEditor } from "@/components/entry-editor";
import { ListFields } from "@/components/list-fields";
import { PlacePicker } from "@/components/place-picker";
import { PublishControls } from "@/components/publish-controls";

export const metadata: Metadata = { title: "Edit list", robots: { index: false } };

export default async function EditListPage(props: PageProps<"/lists/[id]/edit">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=/lists/${id}/edit`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [d, cities] = await Promise.all([getListById(id), getCities()]);
  if (!d || d.owner.id !== viewer.id) notFound();
  const { list, city, entries } = d;

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-8 pb-16">
      <div className="flex flex-wrap items-center gap-3 mb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight flex-1">Edit list</h1>
        <span className={`text-sm font-semibold px-3 py-1.5 rounded-full ${list.is_public ? "bg-accent-soft text-accent-ink" : "bg-sand"}`}>
          {list.is_public ? "Published" : "Private draft"}
        </span>
        <Link href={`/${city.slug}/${list.slug}`} className="h-10 px-4 rounded-full border border-line-2 text-sm font-semibold inline-flex items-center">
          View list
        </Link>
      </div>
      {sp.copied && (
        <div className="mb-6 rounded-xl bg-accent-wash border border-accent-line px-4 py-3 text-sm">
          Copied. It&apos;s yours now: rename it, reorder, swap places, then publish when it&apos;s ready.
        </div>
      )}
      {sp.imported && (
        <div className="mb-6 rounded-xl bg-accent-wash border border-accent-line px-4 py-3 text-sm">
          Imported {entries.length} places. Add a line on why each one is there, then publish.
        </div>
      )}
      {list.source_url && (
        <p className="mb-6 text-sm text-muted">
          Source:{" "}
          <a href={list.source_url} target="_blank" rel="noopener nofollow" className="underline font-semibold text-ink-2">
            {list.source_name ?? new URL(list.source_url).hostname}
          </a>
          . Your published list links back to it.
        </p>
      )}
      <div className="flex flex-wrap gap-10 items-start">
        <section className="min-w-0" style={{ flex: "999 1 560px" }}>
          <PlacePicker listId={list.id} cityId={city.id} cityName={city.name} />
          <div className="mt-6">
            <EntryEditor listId={list.id} entries={entries} />
          </div>
        </section>
        <aside className="min-w-0 flex flex-col gap-8" style={{ flex: "1 1 340px" }}>
          <PublishControls listId={list.id} isPublic={list.is_public} entryCount={entries.length} deletable={!list.kind} />
          <ListFields
            action={updateList.bind(null, list.id)}
            cities={cities}
            defaults={{ title: list.title, description: list.description, city_id: list.city_id, tags: list.tags, category: list.category }}
            submitLabel="Save details"
          />
        </aside>
      </div>
    </main>
  );
}
