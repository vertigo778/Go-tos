"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { addComment, deleteComment } from "@/app/actions";
import { Avatar } from "@/components/avatar";
import { timeAgo } from "@/lib/format";
import type { Comment, Profile } from "@/lib/types";

export function Comments({
  listId,
  listOwnerId,
  comments,
  viewer,
}: {
  listId: string;
  listOwnerId: string;
  comments: Comment[];
  viewer: Profile | null;
}) {
  const path = usePathname();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);

  return (
    <section className="mt-10" aria-labelledby="comments-h">
      <h2 id="comments-h" className="font-display text-[32px] font-semibold mb-4">
        Keeper talk <span className="text-muted font-medium">· {comments.length}</span>
      </h2>
      {viewer ? (
        <form
          className="flex gap-3 items-start border border-line-2 rounded-[var(--radius-card)] bg-paper px-4 py-3 mb-5"
          onSubmit={(e) => {
            e.preventDefault();
            const body = ref.current?.value ?? "";
            start(async () => {
              const res = await addComment(listId, body, path);
              if (res.error) setError(res.error);
              else {
                setError(null);
                if (ref.current) ref.current.value = "";
              }
            });
          }}
        >
          <Avatar name={viewer.display_name} url={viewer.avatar_url} size={32} seed={viewer.id} />
          <textarea
            ref={ref}
            rows={1}
            maxLength={2000}
            placeholder="Add your take. Been there? Disagree with a ranking?"
            aria-label="Add a comment"
            className="flex-1 border-0 outline-none resize-y text-[15px] py-1.5"
          />
          <button disabled={pending} className="h-9 px-4 rounded-full bg-accent text-on-accent text-sm font-semibold">
            Post
          </button>
        </form>
      ) : (
        <p className="mb-5 text-muted">
          <Link href={`/login?next=${encodeURIComponent(path)}`} className="text-accent font-semibold">Sign in</Link> to join the conversation.
        </p>
      )}
      {error && <p role="alert" className="text-accent text-sm mb-4">{error}</p>}
      <div className="flex flex-col gap-5">
        {comments.map((c) => (
          <div key={c.id} className="flex gap-3">
            <Avatar name={c.author.display_name} url={c.author.avatar_url} size={32} seed={c.author.id} />
            <div className="flex-1">
              <div className="text-sm font-semibold">
                <Link href={`/u/${c.author.username}`}>{c.author.display_name}</Link>{" "}
                <span className="font-normal text-muted">· {timeAgo(c.created_at)}</span>
                {viewer && (viewer.id === c.author.id || viewer.id === listOwnerId) && (
                  <button
                    className="ml-3 text-xs text-muted hover:text-accent"
                    onClick={() => start(async () => void (await deleteComment(c.id, path)))}
                  >
                    Delete
                  </button>
                )}
              </div>
              <p className="mt-1 text-[15px] leading-normal text-ink-2 whitespace-pre-line">{c.body}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
