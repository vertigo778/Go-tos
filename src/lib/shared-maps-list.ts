import "server-only";
import { getListPath, listIdFromUrl, parseList, type MapsList } from "@/lib/google-maps-list";

export class SharedListError extends Error {}

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; GoTosListImporter/1.0)" };
const TIMEOUT_MS = 15_000;
const SHORT_LINK = /^(maps\.app\.goo\.gl|goo\.gl)$/;
const NOT_A_LIST = "That isn't a link to a Google Maps list. In Google Maps, open the list, tap Share, and copy the link.";

/** Short links redirect to the list. Only Google's own short-link hosts are ever fetched. */
async function resolveListId(raw: string): Promise<string> {
  let link = raw.trim();
  for (let hop = 0; hop < 4; hop++) {
    const id = listIdFromUrl(link);
    if (id) return id;
    if (!URL.canParse(link)) break;
    const url = new URL(link);
    if (url.protocol !== "https:" || url.port || !SHORT_LINK.test(url.hostname)) break;
    const res = await fetch(url, { redirect: "manual", headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    const next = res.headers.get("location");
    if (!next) break;
    link = new URL(next, url).toString();
  }
  throw new SharedListError(NOT_A_LIST);
}

/** Reads a list that its owner shared by link. No sign-in is involved. */
export async function fetchSharedList(raw: string): Promise<MapsList> {
  const id = await resolveListId(raw);
  const res = await fetch(`https://www.google.com${getListPath({ id, type: 1 })}`, {
    redirect: "manual",
    headers: HEADERS,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new SharedListError("Google Maps isn't letting us read that list right now. Try again in a few minutes.");
  const list = parseList(await res.text());
  if (!list) throw new SharedListError("We couldn't read that list. Check that link sharing is on for it in Google Maps.");
  if (list.places.length === 0) throw new SharedListError("That list has no places in it.");
  return list;
}
