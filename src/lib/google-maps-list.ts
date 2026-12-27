/**
 * Reads Google Maps saved lists from the responses Maps' own web app uses.
 * Google publishes no API or docs for these: they are nested arrays with no
 * field names, and they can change without notice. Every index we rely on is in
 * this file, for both shared links and the browser add-on, so a change at
 * Google is fixed here and deployed with the site. The add-on only passes raw
 * responses along and doesn't need a new release.
 */

export type MapsListRef = {
  id: string;
  /** Google's list type: 1 is a list someone made; others are built in. */
  type: number;
  name: string;
  count: number | null;
};

export type MapsPlace = { name: string; note: string; address: string; lat: number | null; lng: number | null; googlePlaceId: string | null };
export type MapsList = MapsListRef & { places: MapsPlace[] };

/** Most places Maps returns in one response. */
const PAGE = 500;
const LIST_ID = /^[\w-]{10,80}$/;

const at = (v: unknown, ...path: number[]): unknown => path.reduce<unknown>((x, i) => (Array.isArray(x) ? x[i] : undefined), v);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Responses start with an anti-hijacking line: )]}' */
function parseBody(body: string): unknown {
  return JSON.parse(body.replace(/^\)\]\}'\s*/, ""));
}

/** The list id in a Maps list address, or null when the link is something else. */
export function listIdFromUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!/^(www\.|maps\.)?google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(url.hostname)) return null;
  const path = url.pathname;
  const m = path.match(/\/maps\/placelists\/list\/([\w-]{10,80})/) ?? path.match(/\/data=.*!11m\d+!2s([\w-]{10,80})/);
  return m?.[1] ?? null;
}

export function getListPath(ref: Pick<MapsListRef, "id" | "type">): string {
  const pb = `!1m2!1s${ref.id}!2e${ref.type}!2e2!3e2!4i${PAGE}`;
  return `/maps/preview/entitylist/getlist?authuser=0&hl=en&gl=us&pb=${encodeURIComponent(pb)}`;
}

function listRef(v: unknown): MapsListRef | null {
  const id = at(v, 0, 0);
  const type = at(v, 0, 1);
  if (typeof id !== "string" || !LIST_ID.test(id) || typeof type !== "number" || !Number.isInteger(type)) return null;
  const name = str(at(v, 4));
  return name ? { id, type, name, count: num(at(v, 12)) } : null;
}

/**
 * Maps identifies a place by two 64-bit numbers. A Places API place id
 * ("ChIJ...") is those same numbers packed as a small protobuf, so we can look
 * the exact place up instead of searching for its name.
 */
export function placeIdFromFeature(a: unknown, b: unknown): string | null {
  if (typeof a !== "string" || typeof b !== "string" || !/^-?\d{1,20}$/.test(a) || !/^-?\d{1,20}$/.test(b)) return null;
  const bytes = new Uint8Array(20);
  const view = new DataView(bytes.buffer);
  bytes.set([0x0a, 0x12, 0x09]);
  view.setBigUint64(3, BigInt.asUintN(64, BigInt(a)), true);
  bytes[11] = 0x11;
  view.setBigUint64(12, BigInt.asUintN(64, BigInt(b)), true);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Every list described anywhere in a response, in order, without repeats. */
export function findLists(body: string): MapsListRef[] {
  const found = new Map<string, MapsListRef>();
  const walk = (v: unknown, depth: number) => {
    if (!Array.isArray(v) || depth > 12) return;
    const ref = listRef(v);
    if (ref) {
      if (!found.has(ref.id)) found.set(ref.id, ref);
      return;
    }
    for (const x of v) walk(x, depth + 1);
  };
  walk(parseBody(body), 0);
  return [...found.values()];
}

/** One list with its places. Null when Google returned no list (private, deleted, or the format changed). */
export function parseList(body: string): MapsList | null {
  let list: unknown;
  try {
    list = at(parseBody(body), 0);
  } catch {
    return null;
  }
  const ref = listRef(list);
  if (!ref) return null;
  const items = at(list, 8);
  const places: MapsPlace[] = [];
  for (const item of Array.isArray(items) ? items : []) {
    const name = str(at(item, 2));
    if (!name) continue;
    places.push({
      name: name.slice(0, 200),
      note: str(at(item, 3)).replace(/\s*[\r\n]+\s*/g, " ").slice(0, 280),
      address: str(at(item, 1, 4)).slice(0, 300),
      lat: num(at(item, 1, 5, 2)),
      lng: num(at(item, 1, 5, 3)),
      googlePlaceId: placeIdFromFeature(at(item, 1, 6, 0), at(item, 1, 6, 1)),
    });
  }
  return { ...ref, places };
}
