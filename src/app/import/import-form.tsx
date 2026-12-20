"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { builtInListFor, listNameFromFilename } from "@/lib/takeout";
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
        className="h-12 rounded-full bg-accent text-on-accent hover:text-on-accent font-semibold inline-flex items-center justify-center"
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
      <button disabled={pending} className="h-12 rounded-full bg-accent text-on-accent font-semibold">
        {pending ? "Reading the page and matching places… this can take a minute" : "Import"}
      </button>
      {state.error && <p role="alert" className="text-heat text-sm">{state.error}</p>}
    </form>
  );
}

type Target = "new" | "favorites" | "want_to_go";
type Row = {
  file: File;
  target: Target;
  cityId: string;
  title: string;
  state: "ready" | "working" | "done" | "failed";
  result?: ImportResult;
};

const TARGET_LABEL: Record<Exclude<Target, "new">, string> = { favorites: "Favorites", want_to_go: "Want to Go" };

/**
 * Takeout CSVs, one or many. Pick files, check where each one goes (Google's
 * "Favorite places" and "Want to go" exports default to your built-in lists),
 * import them all, then open the results.
 */
export function ImportForm({ cities }: { cities: City[] }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [phase, setPhase] = useState<"pick" | "running" | "done">("pick");
  const fileInput = useRef<HTMLInputElement>(null);
  const shared = useRef<HTMLDivElement>(null);

  const addFiles = (list: FileList | null) => {
    const picked = [...(list ?? [])].filter((f) => f.size > 0);
    setRows((prev) => [
      ...prev,
      ...picked
        .filter((f) => !prev.some((r) => r.file.name === f.name && r.file.size === f.size))
        .map((f): Row => ({
          file: f,
          target: builtInListFor(f.name) ?? "new",
          cityId: "auto",
          title: listNameFromFilename(f.name),
          state: "ready",
        })),
    ]);
    if (fileInput.current) fileInput.current.value = "";
  };
  const update = (i: number, patch: Partial<Row>) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function runAll() {
    const box = shared.current;
    const category = (box?.querySelector("[name=category]") as HTMLSelectElement | null)?.value ?? "mixed";
    const visibility = (box?.querySelector("[name=visibility]:checked") as HTMLInputElement | null)?.value ?? "private";
    setPhase("running");
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      update(i, { state: "working" });
      const one = new FormData();
      one.set("file", r.file);
      one.set("city_id", r.cityId);
      one.set("target", r.target);
      one.set("title", r.title);
      one.set("category", category);
      one.set("visibility", visibility);
      let result: ImportResult;
      try {
        result = await importTakeout({}, one);
      } catch {
        result = { error: "Something went wrong with this file." };
      }
      update(i, { state: result.listId ? "done" : "failed", result });
    }
    setPhase("done");
  }

  const hasNew = rows.some((r) => r.target === "new");
  const done = rows.filter((r) => r.state === "done");

  return (
    <div className="flex flex-col gap-5">
      {phase === "pick" && (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Saved list CSVs</span>
          <input ref={fileInput} type="file" accept=".csv,text/csv" multiple className="text-sm" onChange={(e) => addFiles(e.target.files)} />
          <span className="text-xs text-muted">Pick one file or the whole Saved folder&apos;s CSVs. You can check each one before importing.</span>
        </label>
      )}

      {phase === "done" && (
        <div className="rounded-[var(--radius-card)] border border-accent-line bg-accent-wash p-5 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[200px]">
            <div className="font-display text-2xl font-semibold">
              Imported {done.length} of {rows.length} {rows.length === 1 ? "file" : "files"}
            </div>
            <div className="text-sm text-ink-2">New lists start as you chose. Open any one below to tidy it up.</div>
          </div>
          <Link href="/me" className="h-11 px-5 rounded-full bg-accent text-on-accent hover:text-on-accent font-semibold inline-flex items-center">
            Go to My Go-Tos
          </Link>
          <button
            onClick={() => {
              setRows([]);
              setPhase("pick");
            }}
            className="h-11 px-5 rounded-full border border-line-2 bg-paper font-semibold"
          >
            Import more
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2.5" aria-label="Files to import">
          {rows.map((r, i) => (
            <li key={`${r.file.name}-${i}`} className="rounded-xl border border-line bg-paper p-4 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <span className="font-semibold flex-1 min-w-0 truncate">{r.file.name}</span>
                {phase === "pick" && (
                  <button aria-label={`Remove ${r.file.name}`} onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))} className="text-muted hover:text-heat text-lg leading-none">
                    ×
                  </button>
                )}
                {r.state === "working" && <span className="text-sm text-muted">Matching places…</span>}
                {r.state === "failed" && <span className="text-sm text-heat">{r.result?.error}</span>}
              </div>
              {phase === "pick" ? (
                <div className="flex flex-wrap gap-2.5">
                  <select
                    aria-label={`Where ${r.file.name} goes`}
                    value={r.target}
                    onChange={(e) => update(i, { target: e.target.value as Target })}
                    className="h-10 px-3 rounded-lg border border-line-2 bg-paper text-sm"
                  >
                    <option value="new">New list</option>
                    <option value="favorites">Add to my Favorites (private)</option>
                    <option value="want_to_go">Add to my Want to Go (private)</option>
                  </select>
                  {r.target === "new" && (
                    <>
                      <input
                        aria-label={`Title for ${r.file.name}`}
                        value={r.title}
                        maxLength={120}
                        onChange={(e) => update(i, { title: e.target.value })}
                        className="h-10 px-3 rounded-lg border border-line-2 bg-paper text-sm flex-1 min-w-[160px]"
                      />
                      <select
                        aria-label={`City for ${r.file.name}`}
                        value={r.cityId}
                        onChange={(e) => update(i, { cityId: e.target.value })}
                        className="h-10 px-3 rounded-lg border border-line-2 bg-paper text-sm"
                      >
                        <option value="auto">Detect city</option>
                        {cities.map((c) => (
                          <option key={c.id} value={c.id}>{c.is_multi ? "Many cities" : c.name}</option>
                        ))}
                      </select>
                    </>
                  )}
                  {r.target !== "new" && builtInListFor(r.file.name) === r.target && (
                    <span className="text-xs text-muted self-center">This looks like your Google Maps {TARGET_LABEL[r.target]} list.</span>
                  )}
                </div>
              ) : (
                r.state === "done" &&
                r.result && (
                  <div className="text-sm text-ink-2 flex flex-wrap gap-x-3 gap-y-1">
                    <span>
                      {r.result.matched} {r.result.matched === 1 ? "place" : "places"} {r.target === "new" ? "in" : "added to"}{" "}
                      <b className="text-ink">{r.result.listTitle}</b>
                      {r.target === "new" ? ` · ${r.result.cityName}` : ""}
                      {r.result.unmatched?.length ? ` · ${r.result.unmatched.length} not matched` : ""}
                    </span>
                    {phase === "done" && r.result.listPath && (
                      <Link href={r.result.listPath} className="font-semibold text-accent">
                        Open
                      </Link>
                    )}
                  </div>
                )
              )}
            </li>
          ))}
        </ul>
      )}

      {phase === "pick" && rows.length > 0 && (
        <div ref={shared} className="flex flex-col gap-5">
          {hasNew && (
            <>
              <CategoryField className={input} />
              <VisibilityField />
            </>
          )}
          <button onClick={() => void runAll()} className="h-12 rounded-full bg-accent text-on-accent font-semibold">
            Import {rows.length} {rows.length === 1 ? "file" : "files"}
          </button>
        </div>
      )}
      {phase === "running" && <p className="text-sm text-muted">Importing… keep this tab open.</p>}
    </div>
  );
}
