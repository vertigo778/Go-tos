"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/app/actions";
import type { Category, City } from "@/lib/types";
import { CategoryField } from "@/components/category-field";
import { VisibilityField } from "@/components/visibility-field";
import { defaultCity } from "@/lib/city-guess";

const input = "h-12 px-4 rounded-xl border border-line-2 outline-none focus:border-ink w-full";

export function ListFields({
  action,
  cities,
  defaults,
  submitLabel,
}: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>;
  cities: City[];
  defaults?: { title: string; description: string | null; city_id: string; tags: string[]; category: Category };
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Title</span>
        <input name="title" required minLength={3} maxLength={120} defaultValue={defaults?.title} placeholder="Best tacos in Los Angeles" className={input} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">City</span>
        <select name="city_id" required defaultValue={defaults?.city_id ?? defaultCity(cities)?.id} className={input}>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>{c.is_multi ? "Many cities (spans more than one)" : c.name}</option>
          ))}
        </select>
      </label>
      <CategoryField defaultValue={defaults?.category} className={input} />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">What&apos;s this list about?</span>
        <textarea name="description" maxLength={1000} rows={3} defaultValue={defaults?.description ?? ""} placeholder="Your rules: what's in, what's out, how it's ordered." className="px-4 py-3 rounded-xl border border-line-2 outline-none focus:border-ink" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Tags</span>
        <input name="tags" defaultValue={defaults?.tags.join(", ")} placeholder="Tacos, Street food, Under $20" className={input} />
        <span className="text-xs text-muted">Up to 6, separated by commas. The first one shows on cards.</span>
      </label>
      {!defaults && <VisibilityField />}
      <button disabled={pending} className="h-12 rounded-full bg-accent text-on-accent font-semibold">{pending ? "Saving…" : submitLabel}</button>
      {state.error && <p role="alert" className="text-accent text-sm">{state.error}</p>}
    </form>
  );
}
