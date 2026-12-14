"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { importFromUrl, importTakeout, type ImportResult } from "@/app/actions";
import type { City } from "@/lib/types";
import { CategoryField } from "@/components/category-field";
import { VisibilityField } from "@/components/visibility-field";
import { defaultCity } from "@/lib/city-guess";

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
      <select name="city_id" required defaultValue={defaultCity(cities)?.id} className={input}>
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
      <VisibilityField />
      <button disabled={pending} className="h-12 rounded-full bg-accent text-white font-semibold">
        {pending ? "Reading the page and matching places… this can take a minute" : "Import"}
      </button>
      {state.error && <p role="alert" className="text-heat text-sm">{state.error}</p>}
    </form>
  );
}

type FileStatus = { name: string; state: "waiting" | "working" | "done" | "failed"; result?: ImportResult };

/** Several Takeout CSVs at once. Each becomes its own draft; the city is detected per file unless one is chosen. */
export function ImportForm({ cities }: { cities: City[] }) {
  const [files, setFiles] = useState<FileStatus[]>([]);
  const [running, setRunning] = useState(false);

  async function run(form: HTMLFormElement) {
    const data = new FormData(form);
    const picked = data.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
    if (picked.length === 0) return;
    setRunning(true);
    setFiles(picked.map((f) => ({ name: f.name, state: "waiting" })));
    for (let i = 0; i < picked.length; i++) {
      setFiles((prev) => prev.map((x, j) => (j === i ? { ...x, state: "working" } : x)));
      const one = new FormData();
      one.set("file", picked[i]);
      one.set("city_id", String(data.get("city_id")));
      one.set("category", String(data.get("category")));
      one.set("visibility", String(data.get("visibility") ?? "private"));
      if (picked.length === 1 && data.get("title")) one.set("title", String(data.get("title")));
      let result: ImportResult;
      try {
        result = await importTakeout({}, one);
      } catch {
        result = { error: "Something went wrong with this file." };
      }
      setFiles((prev) => prev.map((x, j) => (j === i ? { ...x, state: result.listId ? "done" : "failed", result } : x)));
    }
    setRunning(false);
  }

  return (
    <div className="flex flex-col gap-5">
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          void run(e.currentTarget);
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Saved list CSVs</span>
          <input type="file" name="files" accept=".csv,text/csv" multiple required className="text-sm" />
          <span className="text-xs text-muted">Pick as many as you like. Each file becomes its own list.</span>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">City</span>
          <select name="city_id" required defaultValue="auto" className={input}>
            <option value="auto">Detect from each file</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>{c.is_multi ? "Many cities (spans more than one)" : c.name}</option>
            ))}
          </select>
          <span className="text-xs text-muted">
            We look for a city in the file name, then at where the places are. Lists spread across cities go under Many cities.
          </span>
        </label>
        <CategoryField className={input} />
        <TitleField placeholder="Only used for a single file. Defaults to the file name" />
        <VisibilityField />
        <button disabled={running} className="h-12 rounded-full bg-accent text-white font-semibold">
          {running ? "Importing… keep this tab open" : "Import"}
        </button>
      </form>
      {files.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Import progress">
          {files.map((f, i) => (
            <li key={i} className="rounded-xl border border-line bg-paper px-4 py-3 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold flex-1 min-w-0 truncate">{f.name}</span>
              {f.state === "waiting" && <span className="text-muted">Waiting</span>}
              {f.state === "working" && <span className="text-muted">Matching places…</span>}
              {f.state === "failed" && <span className="text-heat">{f.result?.error}</span>}
              {f.state === "done" && f.result && (
                <>
                  <span className="text-ink-2">
                    Imported {f.result.matched} places · {f.result.cityName}
                    {f.result.unmatched?.length ? ` · ${f.result.unmatched.length} not matched` : ""}
                  </span>
                  <Link href={`/lists/${f.result.listId}/edit?imported=1`} className="font-semibold text-accent">
                    Review
                  </Link>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
