"use client";

import { useState, useTransition } from "react";
import { deleteList, setPublished } from "@/app/actions";

export function PublishControls({
  listId,
  isPublic,
  entryCount,
  compact = false,
  deletable = true,
}: {
  listId: string;
  isPublic: boolean;
  entryCount: number;
  /** Just the publish button, for the list page banner. */
  compact?: boolean;
  /** Built-in lists (Favorites, Want to Go) can't be deleted. */
  deletable?: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await setPublished(listId, !isPublic);
            setError(res.error ?? null);
          })
        }
        className={`${compact ? "h-9 px-4 text-sm" : "h-12"} rounded-full font-semibold ${isPublic ? "border border-line-2" : "bg-accent text-on-accent"}`}
      >
        {isPublic ? "Unpublish (make private)" : entryCount < 3 ? `Publish (add ${3 - entryCount} more)` : "Publish list"}
      </button>
      {error && <p role="alert" className="text-accent text-sm">{error}</p>}
      {compact || !deletable ? null : confirming ? (
        <div className="flex gap-2 items-center text-sm">
          <span>Delete this list for good?</span>
          <button className="font-semibold text-accent" onClick={() => start(async () => void (await deleteList(listId)))}>Delete</button>
          <button className="text-muted" onClick={() => setConfirming(false)}>Cancel</button>
        </div>
      ) : (
        <button className="text-sm text-muted hover:text-accent self-start" onClick={() => setConfirming(true)}>
          Delete list
        </button>
      )}
    </div>
  );
}
