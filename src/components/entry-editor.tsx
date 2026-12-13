"use client";

import { useState, useTransition } from "react";
import { reorderEntries, removeEntry, updateEntryNote } from "@/app/actions";
import { DownIcon, UpIcon } from "@/components/icons";
import { placeMeta } from "@/lib/format";
import type { Entry } from "@/lib/types";

export function EntryEditor({ listId, entries }: { listId: string; entries: Entry[] }) {
  const [order, setOrder] = useState(entries);
  const [, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // Reset local order when the server sends a new list (after add/remove).
  const [source, setSource] = useState(entries);
  if (source !== entries) {
    setSource(entries);
    setOrder(entries);
  }

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    start(async () => {
      const res = await reorderEntries(listId, next.map((e) => e.id));
      if (res.error) setError(res.error);
    });
  };

  if (order.length === 0) {
    return <p className="text-muted py-6">No places yet. Search above to add your first pick.</p>;
  }
  return (
    <>
      {error && <p role="alert" className="text-accent text-sm">{error}</p>}
      <ol className="list-none p-0 m-0">
        {order.map((e, i) => (
          <li key={e.id} className="flex gap-4 items-start py-4 border-b border-line">
            <span className="font-display text-2xl font-bold text-faint w-8 shrink-0">{i + 1}</span>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-lg">{e.place.name}</div>
              <div className="text-[13px] text-muted mb-2">{placeMeta(e.place) || e.place.address}</div>
              <NoteField entryId={e.id} initial={e.note ?? ""} />
            </div>
            <div className="flex flex-col items-center gap-1 shrink-0">
              <button aria-label={`Move ${e.place.name} up`} disabled={i === 0} onClick={() => move(i, -1)} className="w-9 h-8 rounded-lg hover:bg-sand flex items-center justify-center">
                <UpIcon />
              </button>
              <button aria-label={`Move ${e.place.name} down`} disabled={i === order.length - 1} onClick={() => move(i, 1)} className="w-9 h-8 rounded-lg hover:bg-sand flex items-center justify-center">
                <DownIcon />
              </button>
              <button
                className="text-xs text-muted hover:text-accent mt-1"
                onClick={() => {
                  setOrder(order.filter((x) => x.id !== e.id));
                  start(async () => {
                    const res = await removeEntry(e.id, listId);
                    if (res.error) setError(res.error);
                  });
                }}
              >
                Remove
              </button>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

export function NoteField({ entryId, initial, inline = false }: { entryId: string; initial: string; inline?: boolean }) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const save = async () => {
    if (value === saved) return;
    setStatus("saving");
    const res = await updateEntryNote(entryId, value);
    if (res.error) setStatus("error");
    else {
      setSaved(value);
      setStatus("saved");
    }
  };
  return (
    <div>
      <input
        value={value}
        maxLength={280}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        placeholder={inline ? "Add a note on why it's here…" : "One line on why it's on the list"}
        aria-label="Note"
        className={
          inline
            ? "w-full -mx-2 px-2 py-1 rounded-md border border-transparent hover:border-line focus:border-ink outline-none bg-transparent text-[15px] text-ink-2 placeholder:text-faint"
            : "w-full h-10 px-3 rounded-lg border border-line outline-none focus:border-ink text-[15px]"
        }
      />
      <span className="text-xs text-muted" aria-live="polite">
        {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "error" ? "Couldn't save" : ""}
      </span>
    </div>
  );
}
