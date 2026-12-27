"use client";

import { findLists, getListPath, parseList, type MapsList, type MapsListRef } from "@/lib/google-maps-list";

/**
 * Talks to the Go-Tos browser add-on (see /extension). The add-on opens Google
 * Maps in the member's own browser, where they're already signed in, and hands
 * back Maps' raw responses. Passwords and cookies never leave the browser.
 */
type FromAddon = { from: "gotos-addon"; id?: string; event?: string; body?: string; error?: string; ok?: boolean };

/** Quiet time after the last response before we decide Maps has sent all its lists. */
const SETTLE_MS = 2500;
/** How long signed-in Maps gets to show its lists. */
const LISTS_MS = 30_000;
const SIGN_IN_MS = 5 * 60_000;

function listen(fn: (m: FromAddon) => void): () => void {
  const on = (e: MessageEvent) => {
    if (e.source === window && e.origin === window.location.origin && e.data?.from === "gotos-addon") fn(e.data as FromAddon);
  };
  window.addEventListener("message", on);
  return () => window.removeEventListener("message", on);
}

function ask(type: string, extra: Record<string, unknown> = {}, timeoutMs = 20_000): Promise<FromAddon> {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const stop = listen((m) => {
      if (m.id !== id) return;
      clearTimeout(timer);
      stop();
      if (m.error) reject(new Error(m.error));
      else resolve(m);
    });
    const timer = setTimeout(() => {
      stop();
      reject(new Error("timeout"));
    }, timeoutMs);
    window.postMessage({ from: "gotos-page", id, type, ...extra }, window.location.origin);
  });
}

export async function addonInstalled(): Promise<boolean> {
  return ask("ping", {}, 800).then(
    () => true,
    () => false,
  );
}

/** Opens Maps and collects the member's lists, waiting for them to sign in to Google if needed. */
function collectRefs(onSignIn: () => void): Promise<MapsListRef[]> {
  return new Promise((resolve, reject) => {
    const refs = new Map<string, MapsListRef>();
    let settle: ReturnType<typeof setTimeout> | undefined;
    let limit: ReturnType<typeof setTimeout>;
    const finish = (error?: string) => {
      clearTimeout(settle);
      clearTimeout(limit);
      stop();
      if (error) reject(new Error(error));
      else resolve([...refs.values()]);
    };
    const expire = (ms: number) => {
      clearTimeout(limit);
      limit = setTimeout(() => finish("We couldn't find your lists in Google Maps. Google may have changed how Maps works."), ms);
    };
    const stop = listen((m) => {
      if (m.event === "signed-out") {
        onSignIn();
        expire(SIGN_IN_MS);
      } else if (m.event === "ready") {
        expire(LISTS_MS);
      } else if (m.event === "closed") {
        finish("The Google Maps tab was closed before we could read your lists.");
      } else if (m.event === "capture" && m.body) {
        try {
          for (const r of findLists(m.body)) if (!refs.has(r.id)) refs.set(r.id, r);
        } catch {
          return; // Not a response we understand; another one may be.
        }
        if (refs.size > 0) {
          clearTimeout(settle);
          settle = setTimeout(() => finish(), SETTLE_MS);
        }
      }
    });
    expire(LISTS_MS);
    ask("start").catch(() => finish("The add-on couldn't open Google Maps. Reload this page and try again."));
  });
}

export type Collected = { lists: MapsList[]; failed: string[] };

export async function collectMyLists(on: { signIn: () => void; progress: (done: number, total: number) => void }): Promise<Collected> {
  try {
    const refs = await collectRefs(on.signIn);
    const lists: MapsList[] = [];
    const failed: string[] = [];
    for (const [i, ref] of refs.entries()) {
      on.progress(i, refs.length);
      const list = await ask("fetch", { path: getListPath(ref) }).then(
        (m) => parseList(m.body ?? ""),
        () => null,
      );
      if (!list) failed.push(ref.name);
      else if (list.places.length > 0) lists.push(list);
    }
    if (lists.length === 0) {
      throw new Error(failed.length ? "Google Maps showed your lists but wouldn't open them. Try again in a few minutes." : "Your Google Maps lists are empty.");
    }
    return { lists, failed };
  } finally {
    // Closes the Maps tab and brings this one back to the front.
    await ask("finish").catch(() => undefined);
  }
}
