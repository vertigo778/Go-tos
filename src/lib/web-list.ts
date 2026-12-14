/**
 * Pulls the places out of a "best of" web page (an Eater map, a blog list…).
 *
 * We only take facts: each place's name, plus an address or coordinates when
 * the page publishes them, so we can match it to a Google place. The source's
 * write-ups and photos are never copied; the list links back to the page.
 *
 * Sources, best first:
 *  1. schema.org ItemList in JSON-LD (Eater, many publishers).
 *  2. Venue-like objects in embedded JSON (name + address or lat/lng), e.g.
 *     a Next.js __NEXT_DATA__ blob. Also used to add addresses to (1).
 *  3. Headings (h2/h3). Noisy, so the importer only keeps a heading when
 *     Google finds a place with a matching name.
 */

export type WebPlace = { name: string; address: string | null; lat: number | null; lng: number | null };
export type WebList = {
  title: string | null;
  siteName: string | null;
  places: WebPlace[];
  /** "headings" means the names are guesses and need a strict name match. */
  source: "itemlist" | "venues" | "headings" | "none";
};

const MAX_PLACES = 100;

export function extractWebList(html: string): WebList {
  const blobs = jsonBlobs(html);
  const venues = new Map<string, WebPlace>();
  let itemList: { name: string | null; items: WebPlace[] } | null = null;

  for (const blob of blobs) {
    walk(blob, (o) => {
      const type = types(o);
      if (type.includes("ItemList") && Array.isArray(o.itemListElement)) {
        const items = (o.itemListElement as unknown[])
          .map((el) => {
            const rec = asObj(el);
            if (!rec) return null;
            const inner = asObj(rec.item) ?? rec;
            return venueOf(inner, true);
          })
          .filter((p): p is WebPlace => !!p);
        if (items.length >= 2 && (!itemList || items.length > itemList.items.length)) {
          itemList = { name: str(o.name), items };
        }
      }
      const v = venueOf(o, false);
      if (v && (v.address || v.lat != null)) {
        const key = norm(v.name);
        const prev = venues.get(key);
        if (!prev || (!prev.address && v.address) || (prev.lat == null && v.lat != null)) {
          venues.set(key, { ...prev, ...withoutNulls(v) } as WebPlace);
        }
      }
    });
  }

  const title = cleanTitle(
    (itemList as { name: string | null } | null)?.name ?? meta(html, "og:title") ?? tagText(html, "title"),
  );
  const siteName = meta(html, "og:site_name");

  const found = itemList as { name: string | null; items: WebPlace[] } | null;
  if (found) {
    const places = dedupe(
      found.items.map((p) => {
        const v = venues.get(norm(p.name));
        return {
          name: p.name,
          address: p.address ?? v?.address ?? null,
          lat: p.lat ?? v?.lat ?? null,
          lng: p.lng ?? v?.lng ?? null,
        };
      }),
    );
    return { title, siteName, places, source: "itemlist" };
  }
  if (venues.size >= 2) return { title, siteName, places: dedupe([...venues.values()]), source: "venues" };

  const heads = headings(html);
  if (heads.length >= 2) {
    return { title, siteName, places: dedupe(heads.map((name) => ({ name, address: null, lat: null, lng: null }))), source: "headings" };
  }
  return { title, siteName, places: [], source: "none" };
}

/** True when Google's place name plausibly is the name we scraped. */
export function namesMatch(scraped: string, google: string): boolean {
  const a = norm(scraped);
  const b = norm(google);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const ta = new Set(a.split(" ").filter((t) => t.length > 1 && !STOP.has(t)));
  const tb = b.split(" ").filter((t) => t.length > 1 && !STOP.has(t));
  if (ta.size === 0) return false;
  const shared = tb.filter((t) => ta.has(t)).length;
  return shared / ta.size >= 0.5;
}

const STOP = new Set(["the", "and", "restaurant", "cafe", "bar", "of", "la", "los", "angeles", "new", "york", "nyc", "by"]);

export function norm(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// ---------------------------------------------------------------------------

type Obj = Record<string, unknown>;

function jsonBlobs(html: string): unknown[] {
  const out: unknown[] = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    const attrs = m[1].toLowerCase();
    if (!/type\s*=\s*["']?application\/(ld\+)?json/.test(attrs)) continue;
    try {
      out.push(JSON.parse(m[2].trim()));
    } catch {
      // Some sites put several objects or HTML comments in one tag; skip.
    }
  }
  return out;
}

function walk(node: unknown, visit: (o: Obj) => void, depth = 0) {
  if (depth > 40 || node == null || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const n of node) walk(n, visit, depth + 1);
    return;
  }
  visit(node as Obj);
  for (const v of Object.values(node as Obj)) walk(v, visit, depth + 1);
}

function asObj(v: unknown): Obj | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? decode(v.trim()) : null;
}

function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function types(o: Obj): string[] {
  const t = o["@type"];
  return Array.isArray(t) ? t.map(String) : t ? [String(t)] : [];
}

/** A place-like object: a short name plus (optionally) address / coordinates. */
function venueOf(o: Obj, nameOnlyOk: boolean): WebPlace | null {
  const name = str(o.name) ?? str(o.title);
  if (!name || name.length > 100 || name.length < 2) return null;
  const address = addressOf(o.address);
  const geo = asObj(o.geo) ?? asObj(o.location) ?? asObj(o.coordinates) ?? o;
  let lat = num(geo.latitude ?? geo.lat);
  let lng = num(geo.longitude ?? geo.lng ?? geo.lon);
  if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
    lat = null;
    lng = null;
  }
  if (!nameOnlyOk && !address && lat == null) return null;
  return { name, address, lat, lng };
}

function addressOf(v: unknown): string | null {
  if (typeof v === "string") return str(v.replace(/\s+/g, " "));
  const a = asObj(v);
  if (!a) return null;
  const parts = [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode].map(str).filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

function withoutNulls(p: WebPlace): Partial<WebPlace> {
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v != null));
}

function dedupe(places: WebPlace[]): WebPlace[] {
  const seen = new Set<string>();
  const out: WebPlace[] = [];
  for (const p of places) {
    const k = norm(p.name);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(p);
    if (out.length >= MAX_PLACES) break;
  }
  return out;
}

function meta(html: string, prop: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
  return content ? decode(content).trim() || null : null;
}

function tagText(html: string, tag: string): string | null {
  const m = html.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decode(m[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim() || null : null;
}

const SKIP_HEADING = /^(related|more|share|subscribe|sign up|newsletter|comments?|about|faq|read more|you might also|advertis|sponsored|follow us|table of contents)/i;

function headings(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)) {
    let t = decode(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    t = t.replace(/^(?:no\.\s*)?\d{1,3}\s*[.):\-–—]\s*/i, "").trim();
    if (t.length < 2 || t.length > 70 || SKIP_HEADING.test(t) || t.split(" ").length > 8 || /[?!]$/.test(t)) continue;
    out.push(t);
  }
  return out;
}

function cleanTitle(t: string | null): string | null {
  if (!t) return null;
  const s = t.replace(/\s*[|–—-]\s*[^|–—-]{2,40}$/, "").trim();
  return (s.length >= 3 ? s : t).slice(0, 120);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…", eacute: "é", egrave: "è", ntilde: "ñ" };

export function decode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : all;
    }
    return ENTITIES[e.toLowerCase()] ?? all;
  });
}
