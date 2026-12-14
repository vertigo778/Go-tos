"use client";

import Link from "next/link";
import { useActionState } from "react";
import { importTakeout, type ImportResult } from "@/app/actions";
import type { City } from "@/lib/types";

const input = "h-12 px-4 rounded-xl border border-line-2 outline-none focus:border-ink w-full";

export function ImportForm({ cities }: { cities: City[] }) {
  const [state, action, pending] = useActionState<ImportResult, FormData>(importTakeout, {});
  if (state.listId) {
    return (
      <div className="rounded-[var(--radius-card)] border border-line bg-paper p-6 flex flex-col gap-3">
        <div className="font-display text-2xl font-bold">Imported {state.matched} places</div>
        {state.unmatched && state.unmatched.length > 0 && (
          <div className="text-sm text-ink-2">
            We couldn&apos;t match {state.unmatched.length}: {state.unmatched.slice(0, 10).join(", ")}
            {state.unmatched.length > 10 ? "…" : ""}. You can add them by hand.
          </div>
        )}
        <Link href={`/lists/${state.listId}/edit?imported=1`} className="h-12 rounded-full bg-accent text-white hover:text-white font-semibold inline-flex items-center justify-center">
          Review and publish
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Saved list CSV</span>
        <input type="file" name="file" accept=".csv,text/csv" required className="text-sm" />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">City</span>
        <select name="city_id" required defaultValue={cities.find((c) => c.is_launched)?.id} className={input}>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <span className="text-xs text-muted">Places outside this city may not match.</span>
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">List title (optional)</span>
        <input name="title" maxLength={120} placeholder="Defaults to the file name" className={input} />
      </label>
      <button disabled={pending} className="h-12 rounded-full bg-accent text-white font-semibold">
        {pending ? "Matching places… this can take a minute" : "Import as a private draft"}
      </button>
      {state.error && <p role="alert" className="text-accent text-sm">{state.error}</p>}
    </form>
  );
}
