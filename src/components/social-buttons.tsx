"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { copyList, setFollow, setSaved, toggleDefaultList, voteEntry, voteList, type ActionResult } from "@/app/actions";
import { BookmarkIcon, CopyIcon, DownIcon, LinkIcon, UpIcon } from "@/components/icons";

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
  el.className = "fixed bottom-6 left-1/2 -translate-x-1/2 bg-ink text-bg text-sm px-4 py-2.5 rounded-full shadow-lg z-50";
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

/** Outline pill; `primary` is the solid green call to action. */
const pill = (on: boolean, primary = false) =>
  `inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full text-[13px] font-semibold border ${
    on
      ? "border-accent-line bg-accent-soft text-accent-ink"
      : primary
        ? "border-accent bg-accent text-on-accent hover:bg-accent-ink"
        : "border-line-2 bg-paper text-ink hover:border-ink"
  }`;

function voteBtn(on: boolean, up: boolean, compact = false) {
  const color = on ? (up ? "text-accent bg-accent-soft" : "text-down bg-down-soft") : "text-muted bg-transparent hover:bg-sand hover:text-ink";
  return `${compact ? "w-7 h-7" : "w-9 h-8"} rounded-md flex items-center justify-center ${color}`;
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
        <span className="flex flex-col items-center min-w-[44px] leading-none">
          <span className="font-bold text-[14px]">{total}</span>
          <span className="text-[8px] font-bold tracking-[0.12em] text-muted mt-0.5">SCORE</span>
        </span>
        <button disabled={disabled} onClick={() => cast(-1)} aria-label={label[1]} aria-pressed={vote === -1} className={voteBtn(vote === -1, false)}>
          <DownIcon />
        </button>
      </div>
    );
  }
  return (
    <div className="flex items-center shrink-0 rounded-full border border-line bg-paper p-0.5">
      <button disabled={disabled} onClick={() => cast(1)} aria-label={label[0]} aria-pressed={vote === 1} className={voteBtn(vote === 1, true, true)}>
        <UpIcon size={14} />
      </button>
      <span className="text-[13px] font-bold min-w-[22px] text-center">{total}</span>
      <button disabled={disabled} onClick={() => cast(-1)} aria-label={label[1]} aria-pressed={vote === -1} className={voteBtn(vote === -1, false, true)}>
        <DownIcon size={14} />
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

/** Copies the list's direct link (no query string) to the clipboard. */
export function CopyLinkButton({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      className={pill(copied)}
      onClick={async () => {
        const url = `${window.location.origin}${path}`;
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          // Older browsers or blocked clipboard: fall back to a prompt-free selection copy.
          const el = document.createElement("textarea");
          el.value = url;
          el.style.position = "fixed";
          el.style.opacity = "0";
          document.body.appendChild(el);
          el.select();
          document.execCommand("copy");
          el.remove();
        }
        setCopied(true);
        alertSoft("Link copied");
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      <LinkIcon />
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}

/** Heart (Favorites) and flag (Want to Go) toggles for one place, like Google Maps' save. */
export function PlaceSaveButtons({
  placeId,
  placeName,
  initial,
  signedIn,
}: {
  placeId: string;
  placeName: string;
  initial: { favorites: boolean; want_to_go: boolean };
  signedIn: boolean;
}) {
  const [on, setOn] = useState(initial);
  const [, start] = useTransition();
  const router = useRouter();
  const path = usePathname();
  const toggle = (kind: "favorites" | "want_to_go") => {
    if (!signedIn) return router.push(`/login?next=${encodeURIComponent(path)}`);
    const prev = on[kind];
    setOn((o) => ({ ...o, [kind]: !prev }));
    start(async () => {
      const res = await toggleDefaultList(placeId, kind);
      if (res.error) {
        setOn((o) => ({ ...o, [kind]: prev }));
        alertSoft(res.error);
      } else {
        alertSoft(`${res.on ? "Added to" : "Removed from"} ${kind === "favorites" ? "Favorites" : "Want to Go"}`);
      }
    });
  };
  const btn = (active: boolean, color: string) =>
    `h-7 w-7 rounded-full border text-[13px] inline-flex items-center justify-center ${active ? color : "border-line bg-paper text-muted hover:text-ink hover:border-line-2"}`;
  return (
    <div className="flex gap-1">
      <button
        aria-pressed={on.favorites}
        aria-label={`${on.favorites ? "Remove" : "Add"} ${placeName} ${on.favorites ? "from" : "to"} Favorites`}
        title={on.favorites ? "In your Favorites" : "Add to Favorites"}
        onClick={() => toggle("favorites")}
        className={btn(on.favorites, "border-heat-soft bg-heat-soft text-heat")}
      >
        <span aria-hidden>{on.favorites ? "♥" : "♡"}</span>
      </button>
      <button
        aria-pressed={on.want_to_go}
        aria-label={`${on.want_to_go ? "Remove" : "Add"} ${placeName} ${on.want_to_go ? "from" : "to"} Want to Go`}
        title={on.want_to_go ? "In your Want to Go" : "Add to Want to Go"}
        onClick={() => toggle("want_to_go")}
        className={btn(on.want_to_go, "border-accent-line bg-accent-soft text-accent-ink")}
      >
        <span aria-hidden>⚑</span>
      </button>
    </div>
  );
}

export { alertSoft };
