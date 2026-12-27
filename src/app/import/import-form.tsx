"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { builtInListFor, listNameFromFilename } from "@/lib/takeout";
import { importFromUrl, importMapsList, importTakeout, readSharedMapsList, type ImportResult } from "@/app/actions";
import { addonInstalled, collectMyLists } from "@/lib/maps-addon";
import type { MapsList } from "@/lib/google-maps-list";
import type { City } from "@/lib/types";
import { CategoryField } from "@/components/category-field";
import { VisibilityField } from "@/components/visibility-field";
import { defaultCity } from "@/lib/city-guess";

const panel = "rounded-[var(--radius-card)] border border-line bg-paper p-5 flex flex-col gap-3";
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
  /** Shown to people, and how rows are told apart. */
  key: string;
  name: string;
  source: File | MapsList;
  include: boolean;
  target: Target;
  cityId: string;
  title: string;
  state: "ready" | "working" | "done" | "failed";
  result?: ImportResult;
};

const TARGET_LABEL: Record<Exclude<Target, "new">, string> = { favorites: "Favorites", want_to_go: "Want to Go" };

const MAX_PLACES = 100;

/**
 * Everything on the Google Maps import page. Lists come from the browser
 * add-on, a shared link or Takeout CSVs, and end up as the same rows: check
 * where each one goes (Google's own "Favorites" and "Want to go" default to
 * your built-in lists), import them all, then open the results.
 */
export function ImportForm({ cities, addonUrl }: { cities: City[]; addonUrl: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [phase, setPhase] = useState<"pick" | "running" | "done">("pick");
  const [addon, setAddon] = useState<"checking" | "missing" | "ready">("checking");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState<"addon" | "link" | null>(null);
  const [problem, setProblem] = useState<{ at: "addon" | "link"; text: string } | null>(null);
  const [link, setLink] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const shared = useRef<HTMLDivElement>(null);

  // Also check again on return from installing it, though Chrome only adds it to pages opened afterwards.
  useEffect(() => {
    const check = () => void addonInstalled().then((yes) => setAddon(yes ? "ready" : "missing"));
    check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, []);

  const addRows = (added: Pick<Row, "key" | "name" | "source">[]) =>
    setRows((prev) => [
      ...prev,
      ...added
        .filter((a) => !prev.some((r) => r.key === a.key))
        .map((a): Row => ({
          ...a,
          include: true,
          target: builtInListFor(a.name) ?? "new",
          cityId: "auto",
          title: listNameFromFilename(a.name),
          state: "ready",
        })),
    ]);
  const addLists = (lists: MapsList[]) => addRows(lists.map((l) => ({ key: l.id, name: l.name, source: l })));
  const addFiles = (list: FileList | null) => {
    addRows([...(list ?? [])].filter((f) => f.size > 0).map((f) => ({ key: `${f.name}-${f.size}`, name: f.name, source: f })));
    if (fileInput.current) fileInput.current.value = "";
  };

  async function readFromAddon() {
    setBusy("addon");
    setProblem(null);
    setStatus("Opening Google Maps…");
    try {
      const { lists, failed } = await collectMyLists({
        signIn: () => setStatus("Sign in to Google in the Maps tab, and we'll carry on from there."),
        progress: (done, total) => setStatus(`Reading your lists… ${done + 1} of ${total}`),
      });
      addLists(lists);
      if (failed.length) setProblem({ at: "addon", text: `Google Maps wouldn't open ${failed.join(", ")}. The rest are below.` });
    } catch (e) {
      setProblem({ at: "addon", text: `${e instanceof Error ? e.message : "Something went wrong."} You can still use a share link or Takeout below.` });
    }
    setStatus("");
    setBusy(null);
  }

  async function readFromLink() {
    setBusy("link");
    setProblem(null);
    const { list, error } = await readSharedMapsList(link).catch(() => ({ list: undefined, error: "Something went wrong. Try again." }));
    if (list) {
      addLists([list]);
      setLink("");
    } else setProblem({ at: "link", text: error ?? "Something went wrong. Try again." });
    setBusy(null);
  }

  const update = (i: number, patch: Partial<Row>) => setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function runAll() {
    const box = shared.current;
    const category = (box?.querySelector("[name=category]") as HTMLSelectElement | null)?.value ?? "mixed";
    const visibility = (box?.querySelector("[name=visibility]:checked") as HTMLInputElement | null)?.value ?? "private";
    setPhase("running");
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r.include) continue;
      update(i, { state: "working" });
      const one = new FormData();
      one.set("city_id", r.cityId);
      one.set("target", r.target);
      one.set("title", r.title);
      one.set("category", category);
      one.set("visibility", visibility);
      let result: ImportResult;
      try {
        if (r.source instanceof File) {
          one.set("file", r.source);
          result = await importTakeout({}, one);
        } else {
          one.set("name", r.name);
          one.set("places", JSON.stringify(r.source.places));
          result = await importMapsList(one);
        }
      } catch {
        result = { error: "Something went wrong with this list." };
      }
      update(i, { state: result.listId ? "done" : "failed", result });
    }
    setPhase("done");
  }

  const chosen = rows.filter((r) => r.include);
  const hasNew = chosen.some((r) => r.target === "new");
  const done = rows.filter((r) => r.state === "done");

  return (
    <div className="flex flex-col gap-5">
      {phase === "pick" && (
        <>
          {(addon === "ready" || (addon === "missing" && addonUrl)) && (
            <section className={panel}>
              <h2 className="font-display text-2xl font-semibold">All your lists at once</h2>
              {addon === "ready" ? (
                <>
                  <p className="text-ink-2 text-sm">
                    We&apos;ll open Google Maps for a few seconds and read your saved lists, private ones too. You choose what to import
                    before anything is added.
                  </p>
                  <button
                    onClick={() => void readFromAddon()}
                    disabled={busy !== null}
                    className="h-12 rounded-full bg-accent text-on-accent font-semibold disabled:opacity-60"
                  >
                    {busy === "addon" ? "Reading Google Maps…" : "Get my Google Maps lists"}
                  </button>
                </>
              ) : (
                <>
                  <p className="text-ink-2 text-sm">
                    Add the Go-Tos helper to Chrome on your computer, then reload this page. It uses the Google sign-in already in your
                    browser, so Go-Tos never sees your password.
                  </p>
                  <a
                    href={addonUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-12 rounded-full bg-accent text-on-accent hover:text-on-accent font-semibold inline-flex items-center justify-center"
                  >
                    Add to Chrome
                  </a>
                </>
              )}
              <p role="status" className="text-sm text-muted empty:hidden">{status}</p>
              {problem?.at === "addon" && <p role="alert" className="text-heat text-sm">{problem.text}</p>}
            </section>
          )}

          <form
            className={panel}
            onSubmit={(e) => {
              e.preventDefault();
              void readFromLink();
            }}
          >
            <h2 className="font-display text-2xl font-semibold">One list, from its link</h2>
            <label className="flex flex-col gap-1.5">
              <span className="text-ink-2 text-sm">In Google Maps, open the list, tap Share, and paste the link here. Works on phones.</span>
              <input
                type="url"
                required
                aria-label="Google Maps list link"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://maps.app.goo.gl/…"
                className={input}
              />
            </label>
            <button disabled={busy !== null} className="h-11 rounded-full border border-line-2 font-semibold disabled:opacity-60">
              {busy === "link" ? "Reading the list…" : "Get this list"}
            </button>
            {problem?.at === "link" && <p role="alert" className="text-heat text-sm">{problem.text}</p>}
          </form>

          <details className={panel}>
            <summary className="font-display text-2xl font-semibold cursor-pointer">Files from Google Takeout</summary>
            <ol className="list-decimal pl-5 my-3 text-ink-2 text-sm flex flex-col gap-2">
              <li>
                Go to <a href="https://takeout.google.com" target="_blank" rel="noopener noreferrer" className="text-accent font-semibold">Google Takeout</a>,
                click &ldquo;Deselect all&rdquo;, then tick only <strong>Saved</strong>.
              </li>
              <li>Create the export and download the zip when Google emails you.</li>
              <li>Unzip it. Each list is a CSV in <code className="bg-sand px-1 rounded">Takeout/Saved/</code>, such as &ldquo;Want to go.csv&rdquo;.</li>
            </ol>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">Saved list CSVs</span>
              <input ref={fileInput} type="file" accept=".csv,text/csv" multiple className="text-sm" onChange={(e) => addFiles(e.target.files)} />
            </label>
          </details>
        </>
      )}

      {phase === "done" && (
        <div className="rounded-[var(--radius-card)] border border-accent-line bg-accent-wash p-5 flex flex-wrap items-center gap-3">
          <div className="flex-1 min-w-[200px]">
            <div className="font-display text-2xl font-semibold">
              Imported {done.length} of {chosen.length} {chosen.length === 1 ? "list" : "lists"}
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
        <ul className="flex flex-col gap-2.5" aria-label="Lists to import">
          {rows.map((r, i) => (phase === "pick" || r.include) && (
            <li key={r.key} className="rounded-xl border border-line bg-paper p-4 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                {phase === "pick" && (
                  <input
                    type="checkbox"
                    aria-label={`Import ${r.name}`}
                    checked={r.include}
                    onChange={(e) => update(i, { include: e.target.checked })}
                    className="size-4 accent-accent"
                  />
                )}
                <span className={`font-semibold flex-1 min-w-0 truncate ${r.include ? "" : "text-muted"}`}>{r.name}</span>
                {phase === "pick" && !(r.source instanceof File) && (
                  <span className="text-sm text-muted whitespace-nowrap">
                    {r.source.places.length} {r.source.places.length === 1 ? "place" : "places"}
                  </span>
                )}
                {r.state === "working" && <span className="text-sm text-muted">Matching places…</span>}
                {r.state === "failed" && <span className="text-sm text-heat">{r.result?.error}</span>}
              </div>
              {phase === "pick" ? r.include && (
                <div className="flex flex-wrap gap-2.5">
                  <select
                    aria-label={`Where ${r.name} goes`}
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
                        aria-label={`Title for ${r.name}`}
                        value={r.title}
                        maxLength={120}
                        onChange={(e) => update(i, { title: e.target.value })}
                        className="h-10 px-3 rounded-lg border border-line-2 bg-paper text-sm flex-1 min-w-[160px]"
                      />
                      <select
                        aria-label={`City for ${r.name}`}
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
                  {r.target !== "new" && builtInListFor(r.name) === r.target && (
                    <span className="text-xs text-muted self-center">This looks like your Google Maps {TARGET_LABEL[r.target]} list.</span>
                  )}
                  {!(r.source instanceof File) && r.source.places.length > MAX_PLACES && (
                    <span className="text-xs text-muted basis-full">Lists hold {MAX_PLACES} places, so only the first {MAX_PLACES} will come over.</span>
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
                      {r.result.leftOut ? ` · ${r.result.leftOut} left out (lists hold ${MAX_PLACES})` : ""}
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
          <button
            onClick={() => void runAll()}
            disabled={chosen.length === 0}
            className="h-12 rounded-full bg-accent text-on-accent font-semibold disabled:opacity-60"
          >
            Import {chosen.length} {chosen.length === 1 ? "list" : "lists"}
          </button>
        </div>
      )}
      {phase === "running" && <p className="text-sm text-muted">Importing… keep this tab open.</p>}
    </div>
  );
}
