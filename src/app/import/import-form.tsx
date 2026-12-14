"use client";

import Link from "next/link";
import { useActionState } from "react";
import { importFromUrl, importTakeout, type ImportResult } from "@/app/actions";
import type { City } from "@/lib/types";
import { CategoryField } from "@/components/category-field";

const input = "h-12 px-4 rounded-xl border border-line-2 bg-paper outline-none focus:border-ink w-full";

function Done({ state }: { state: ImportResult }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-paper p-6 flex flex-col gap-3">
      <div className="font-display text-2xl font-semibold">Imported {state.matched} places</div>
      {state.unmatched && state.unmatched.length > 0 && (
        <div className="text-sm text-ink-2">
          We couldn&apos;t match {state.unmatched.length}: {state.unmatched.slice(0, 10).join(", ")}
          {state.unmatched.length > 10 ? "…" : ""}. You can add them by hand.
        </div>
      )}
      <Link
        href={`/lists/${state.listId}/edit?imported=1`}
        className="h-12 rounded-full bg-accent text-white hover:text-white font-semibold inline-flex items-center justify-center"
      >
        Review and publish
      </Link>
    </div>
  );
}

function CityField({ cities }: { cities: City[] }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">City</span>
      <select name="city_id" required defaultValue={cities.find((c) => c.is_launched)?.id} className={input}>
        {cities.map((c) => (
          <option key={c.id} value={c.id}>{c.is_multi ? "Many cities (spans more than one)" : c.name}</option>
        ))}
      </select>
      <span className="text-xs text-muted">Places outside this city may not match.</span>
    </label>
  );
}

function TitleField({ placeholder }: { placeholder: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">List title (optional)</span>
      <input name="title" maxLength={120} placeholder={placeholder} className={input} />
    </label>
  );
}

export function LinkImportForm({ cities }: { cities: City[] }) {
  const [state, action, pending] = useActionState<ImportResult, FormData>(importFromUrl, {});
  if (state.listId) return <Done state={state} />;
  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Link to the list</span>
        <input
          type="url"
          name="url"
          required
          placeholder="https://la.eater.com/maps/best-los-angeles-restaurants-eater-38-essential"
          className={input}
        />
      </label>
      <CityField cities={cities} />
      <CategoryField className={input} />
      <TitleField placeholder="Defaults to the page's title" />
      <button disabled={pending} className="h-12 rounded-full bg-accent text-white font-semibold">
        {pending ? "Reading the page and matching places… this can take a minute" : "Import as a private draft"}
      </button>
      {state.error && <p role="alert" className="text-heat text-sm">{state.error}</p>}
    </form>
  );
}

export function ImportForm({ cities }: { cities: City[] }) {
  const [state, action, pending] = useActionState<ImportResult, FormData>(importTakeout, {});
  if (state.listId) return <Done state={state} />;
  return (
    <form action={action} className="flex flex-col gap-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Saved list CSV</span>
        <input type="file" name="file" accept=".csv,text/csv" required className="text-sm" />
      </label>
      <CityField cities={cities} />
      <CategoryField className={input} />
      <TitleField placeholder="Defaults to the file name" />
      <button disabled={pending} className="h-12 rounded-full bg-accent text-white font-semibold">
        {pending ? "Matching places… this can take a minute" : "Import as a private draft"}
      </button>
      {state.error && <p role="alert" className="text-heat text-sm">{state.error}</p>}
    </form>
  );
}
