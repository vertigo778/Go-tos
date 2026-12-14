"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { copyList, setFollow, setSaved, voteEntry, voteList, type ActionResult } from "@/app/actions";
import { BookmarkIcon, CopyIcon, DownIcon, UpIcon } from "@/components/icons";

function useAuthAware() {
  const router = useRouter();
  const path = usePathname();
  return (res: ActionResult | undefined, revert: () => void) => {
    if (!res?.error) return;
    revert();
    if (res.error.startsWith("Sign in")) router.push(`/login?next=${encodeURIComponent(path)}`);
    else alertSoft(res.error);
  };
}

function alertSoft(message: string) {
  // Lightweight toast without a dependency.
  const el = document.createElement("div");
  el.textContent = message;
  el.setAttribute("role", "status");
  el.className = "fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink text-white text-sm px-4 py-2.5 rounded-full shadow-lg z-50";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

/** Outline pill; `primary` is the solid green call to action. */
const pill = (on: boolean, primary = false) =>
  `inline-flex items-center gap-1.5 h-11 px-4 rounded-full text-sm font-semibold border ${
    on
      ? "border-accent-line bg-accent-soft text-accent-ink"
      : primary
        ? "border-accent bg-accent text-white hover:bg-accent-ink"
        : "border-line-2 bg-paper text-ink hover:border-ink"
  }`;

function voteBtn(on: boolean, up: boolean, compact = false) {
  const color = on ? (up ? "text-accent bg-accent-soft" : "text-down bg-down-soft") : "text-muted bg-transparent hover:bg-sand hover:text-ink";
  return `${compact ? "w-11 h-9" : "w-11 h-10"} rounded-lg flex items-center justify-center ${color}`;
}

export function VoteControl({
  kind,
  id,
  score,
  initial,
  disabled,
}: {
  kind: "list" | "entry";
  id: string;
  score: number;
  initial: -1 | 0 | 1;
  disabled?: boolean;
}) {
  const [vote, setVote] = useState<-1 | 0 | 1>(initial);
  const [, start] = useTransition();
  const handle = useAuthAware();
  const base = score - initial;

  const cast = (v: -1 | 1) => {
    const prev = vote;
    const next = prev === v ? 0 : v;
    setVote(next);
    start(async () => {
      const res = kind === "list" ? await voteList(id, next) : await voteEntry(id, next);
      handle(res, () => setVote(prev));
    });
  };
  const label = kind === "list" ? ["Upvote list", "Downvote list"] : ["This belongs", "Doesn't belong"];
  const total = (base + vote).toLocaleString("en-US");

  if (kind === "list") {
    return (
      <div className="flex items-center border border-line-2 rounded-full overflow-hidden bg-paper">
        <button disabled={disabled} onClick={() => cast(1)} aria-label={label[0]} aria-pressed={vote === 1} className={voteBtn(vote === 1, true)}>
          <UpIcon />
        </button>
        <span className="flex flex-col items-center min-w-[56px] leading-none">
          <span className="font-bold text-[15px]">{total}</span>
          <span className="text-[9px] font-bold tracking-[0.12em] text-muted mt-0.5">SCORE</span>
        </span>
        <button disabled={disabled} onClick={() => cast(-1)} aria-label={label[1]} aria-pressed={vote === -1} className={voteBtn(vote === -1, false)}>
          <DownIcon />
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-0.5 shrink-0 rounded-xl border border-line bg-paper px-0.5 py-0.5">
      <button disabled={disabled} onClick={() => cast(1)} aria-label={label[0]} aria-pressed={vote === 1} className={voteBtn(vote === 1, true, true)}>
        <UpIcon />
      </button>
      <span className="text-sm font-bold">{total}</span>
      <button disabled={disabled} onClick={() => cast(-1)} aria-label={label[1]} aria-pressed={vote === -1} className={voteBtn(vote === -1, false, true)}>
        <DownIcon />
      </button>
    </div>
  );
}

export function FollowButton({ profileId, initial }: { profileId: string; initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [, start] = useTransition();
  const handle = useAuthAware();
  return (
    <button
      className={pill(on, true)}
      onClick={() => {
        const prev = on;
        setOn(!prev);
        start(async () => handle(await setFollow(profileId, !prev), () => setOn(prev)));
      }}
    >
      {on ? "Following" : "Follow"}
    </button>
  );
}

export function SaveButton({ listId, initial, cityName }: { listId: string; initial: boolean; cityName: string }) {
  const [on, setOn] = useState(initial);
  const [, start] = useTransition();
  const handle = useAuthAware();
  return (
    <button
      className={pill(on, true)}
      onClick={() => {
        const prev = on;
        setOn(!prev);
        start(async () => handle(await setSaved(listId, !prev), () => setOn(prev)));
      }}
    >
      <BookmarkIcon />
      {on ? `Saved for ${cityName}` : "Save this list"}
    </button>
  );
}

export function CopyButton({ listId, signedIn }: { listId: string; signedIn: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const path = usePathname();
  return (
    <button
      className={pill(false)}
      disabled={pending}
      onClick={() => {
        if (!signedIn) return router.push(`/login?next=${encodeURIComponent(path)}`);
        start(async () => {
          const res = await copyList(listId);
          if (res?.error) alertSoft(res.error);
        });
      }}
    >
      <CopyIcon />
      {pending ? "Remixing…" : "Remix it"}
    </button>
  );
}

export { alertSoft };
