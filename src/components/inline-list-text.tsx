"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { updateListText } from "@/app/actions";

/** Owner-only, click-to-edit title or description on the list page. Saves on blur or Enter. */
export function InlineListText({
  listId,
  field,
  initial,
  className,
}: {
  listId: string;
  field: "title" | "description";
  initial: string;
  className?: string;
}) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);
  // Grow with the text (field-sizing isn't in every browser yet).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  const save = async () => {
    const next = value.trim();
    if (next === saved) return setValue(saved);
    setStatus("saving");
    const res = await updateListText(listId, field, next);
    if (res.error) {
      setStatus("error");
      setError(res.error);
      setValue(saved);
    } else {
      setSaved(next);
      setValue(next);
      setStatus("saved");
      setError(null);
    }
  };

  const shared = `w-full -mx-2 px-2 rounded-lg border border-transparent hover:border-line focus:border-ink outline-none bg-transparent resize-none ${className ?? ""}`;
  const isTitle = field === "title";
  return (
    <div className="mb-3">
      <textarea
        ref={ref}
        aria-label={isTitle ? "List title" : "List description"}
        value={value}
        maxLength={isTitle ? 120 : 1000}
        rows={1}
        onChange={(e) => setValue(isTitle ? e.target.value.replace(/[\r\n]+/g, " ") : e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (isTitle || !e.shiftKey)) {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            setValue(saved);
            e.currentTarget.blur();
          }
        }}
        placeholder={isTitle ? "Name your list" : "Add a description: what ties these places together?"}
        className={shared}
      />
      <span className="text-xs text-muted" aria-live="polite">
        {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "error" ? error : ""}
      </span>
    </div>
  );
}
