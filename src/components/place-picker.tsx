"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { addEntry } from "@/app/actions";
import { SearchIcon } from "@/components/icons";
import type { PlaceSuggestion } from "@/lib/types";

function newSessionToken() {
  return crypto.randomUUID();
}

/**
 * Map search for places. Autocomplete requests and the Place Details call
 * that follows a pick share one session token, which Google bills as a
 * single session.
 */
export function PlacePicker({
  listId,
  cityId,
  cityName,
  variant = "form",
  onAdded,
}: {
  listId: string;
  cityId: string;
  cityName: string;
  /** "map" floats over the list page map, Google Maps style. */
  variant?: "form" | "map";
  onAdded?: (entryId: string, name: string) => void;
}) {
  const onMap = variant === "map";
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [active, setActive] = useState(0);
  const session = useRef(newSessionToken());

  useEffect(() => {
    if (q.trim().length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/places/autocomplete?q=${encodeURIComponent(q)}&city=${cityId}&session=${session.current}`,
          { signal: ctrl.signal },
        );
        const json = await res.json();
        setResults(json.suggestions ?? []);
        setActive(0);
        setOpen(true);
      } catch {
        /* aborted */
      }
    }, 200);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, cityId]);

  const pick = (s: PlaceSuggestion) => {
    setOpen(false);
    start(async () => {
      const res = await addEntry(listId, { id: s.id, source: s.source }, session.current);
      session.current = newSessionToken();
      if (res.error) setError(res.error);
      else {
        setError(null);
        if (res.entryId) onAdded?.(res.entryId, s.name);
        setQ("");
        setResults([]);
      }
    });
  };

  return (
    <div className="relative">
      <label htmlFor="place-search" className={onMap ? "sr-only" : "text-sm font-semibold block mb-1.5"}>Add a place</label>
      <input
        id="place-search"
        role="combobox"
        aria-expanded={open}
        aria-controls="place-results"
        aria-autocomplete="list"
        value={q}
        disabled={pending}
        onChange={(e) => {
          setQ(e.target.value);
          if (e.target.value.trim().length < 2) {
            setResults([]);
            setOpen(false);
          }
        }}
        onKeyDown={(e) => {
          if (!open || results.length === 0) return;
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, results.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            pick(results[active]);
          } else if (e.key === "Escape") setOpen(false);
        }}
        placeholder={pending ? "Adding…" : onMap ? `Add a place in ${cityName}` : `Search places in ${cityName}`}
        className={
          onMap
            ? "h-12 pl-11 pr-4 rounded-full bg-paper shadow-lg border border-line outline-none focus:border-ink w-full text-[15px]"
            : "h-12 px-4 rounded-xl border border-line-2 outline-none focus:border-ink w-full"
        }
      />
      {open && results.length > 0 && (
        <ul id="place-results" role="listbox" className="absolute z-10 left-0 right-0 mt-1 bg-paper border border-line-2 rounded-xl shadow-lg overflow-hidden">
          {results.map((r, i) => (
            <li
              key={`${r.source}-${r.id}`}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(r);
              }}
              className={`px-4 py-3 cursor-pointer ${i === active ? "bg-accent-wash" : ""}`}
            >
              <div className="font-semibold">{r.name}</div>
              <div className="text-[13px] text-muted">{r.secondary}</div>
            </li>
          ))}
        </ul>
      )}
      {open && q.length >= 2 && results.length === 0 && (
        <div className="absolute z-10 left-0 right-0 mt-1 bg-paper border border-line-2 rounded-xl px-4 py-3 text-sm text-muted">No matches yet. Keep typing.</div>
      )}
      {onMap && (
        <span aria-hidden className="pointer-events-none absolute left-4 top-3.5 text-muted">
          <SearchIcon />
        </span>
      )}
      {error && (
        <p role="alert" className={`text-accent text-sm mt-2 ${onMap ? "bg-paper rounded-lg px-3 py-2 shadow" : ""}`}>
          {error}
        </p>
      )}
    </div>
  );
}
