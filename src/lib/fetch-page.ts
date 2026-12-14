import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { isPrivate } from "@/lib/ip";

/**
 * Fetches a public web page for the link importer. Guards against being
 * pointed at private infrastructure (SSRF): http(s) only, default ports only,
 * every hop's host must resolve to public addresses, a few redirects at most,
 * and the body is capped.
 */
const MAX_BYTES = 6_000_000;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 4;

export class PageFetchError extends Error {}

export async function fetchPublicPage(raw: string): Promise<{ url: URL; html: string }> {
  let url = parseUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(url.hostname);
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; GoTosListImporter/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new PageFetchError("That page redirected somewhere we couldn't follow.");
      url = parseUrl(new URL(loc, url).toString());
      continue;
    }
    if (!res.ok) throw new PageFetchError(`That site answered with an error (${res.status}).`);
    const type = res.headers.get("content-type") ?? "";
    if (!/html|xml/i.test(type)) throw new PageFetchError("That link isn't a web page.");
    return { url, html: await readCapped(res) };
  }
  throw new PageFetchError("That link redirects too many times.");
}

function parseUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new PageFetchError("That doesn't look like a link. Paste the full address, starting with https://");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new PageFetchError("Only http and https links work.");
  if (url.port && url.port !== "80" && url.port !== "443") throw new PageFetchError("That link uses an unusual port.");
  if (url.username || url.password) throw new PageFetchError("Links with a username or password aren't supported.");
  return url;
}

async function assertPublicHost(host: string) {
  const bare = host.replace(/^\[|\]$/g, "");
  if (/^localhost$|\.local$|\.internal$/i.test(bare)) throw new PageFetchError("That link points to a private address.");
  const addrs = isIP(bare) ? [{ address: bare }] : await lookup(bare, { all: true }).catch(() => []);
  if (addrs.length === 0) throw new PageFetchError("We couldn't find that site.");
  if (addrs.some((a) => isPrivate(a.address))) throw new PageFetchError("That link points to a private address.");
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      break; // Keep what we have; list data is usually near the top.
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
