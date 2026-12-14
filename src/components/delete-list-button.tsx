"use client";

import { useState, useTransition } from "react";
import { deleteList } from "@/app/actions";
import { alertSoft } from "@/components/social-buttons";

/** Delete control for a list card on the dashboard, with an inline confirm. */
export function DeleteListButton({ listId, title }: { listId: string; title: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  if (!confirming) {
    return (
      <button
        onClick={() => setConfirming(true)}
        aria-label={`Delete ${title}`}
        className="h-8 px-3 rounded-full bg-paper/95 border border-line text-[12px] font-semibold text-muted hover:text-heat hover:border-heat shadow-sm"
      >
        Delete
      </button>
    );
  }
  return (
    <div role="group" aria-label={`Confirm deleting ${title}`} className="flex items-center gap-1.5 rounded-full bg-paper border border-heat px-2 py-1 shadow-sm text-[12px]">
      <span className="px-1 font-semibold text-ink">Delete for good?</span>
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await deleteList(listId, true);
            if (res.error) {
              alertSoft(res.error);
              setConfirming(false);
            } else alertSoft(`Deleted “${title}”`);
          })
        }
        className="h-6 px-2.5 rounded-full bg-heat text-white font-semibold"
      >
        {pending ? "Deleting…" : "Delete"}
      </button>
      <button onClick={() => setConfirming(false)} className="h-6 px-2 rounded-full text-muted font-semibold">
        Cancel
      </button>
    </div>
  );
}
