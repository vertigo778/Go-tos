import type { City } from "@/lib/types";

/** Nicknames people put in list names ("NYC eats", "Philly cheesesteaks"). */
const ALIASES: Record<string, string[]> = {
  "los-angeles": ["la", "los angeles", "socal"],
  "new-york": ["nyc", "new york", "manhattan", "brooklyn", "ny"],
  "san-francisco": ["sf", "san francisco", "bay area"],
  "new-orleans": ["nola", "new orleans"],
  "washington-dc": ["dc", "washington dc", "washington d c"],
  philadelphia: ["philly", "philadelphia"],
  "las-vegas": ["vegas", "las vegas"],
  "mexico-city": ["cdmx", "mexico city"],
  honolulu: ["honolulu", "oahu", "waikiki"],
};

export function cityAliases(slug: string): string[] {
  return ALIASES[slug] ?? [];
}

function words(s: string): string {
  return ` ${s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

/** A city named in a file or list name, if exactly one is. */
export function cityFromName(name: string, cities: City[]): City | null {
  const w = words(name);
  const hits = cities.filter((c) => {
    if (c.is_multi) return false;
    const names = [c.name, ...(ALIASES[c.slug] ?? [])].map((n) => words(n).trim());
    return names.some((n) => n && w.includes(` ${n} `));
  });
  return hits.length === 1 ? hits[0] : null;
}

/** Distance in meters between two points. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** The city a point is in: the nearest one, within 1.5x its radius. */
export function cityForPoint(p: { lat: number; lng: number }, cities: City[]): City | null {
  let best: City | null = null;
  let bestD = Infinity;
  for (const c of cities) {
    if (c.is_multi) continue;
    const d = distanceM(p, c);
    if (d <= c.radius_m * 1.5 && d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

/**
 * Decide a list's city from where its places are. One city with most of the
 * places wins; places spread over several cities means "Many cities".
 * Points outside every known city count against a single-city answer.
 */
export function cityForPoints(points: { lat: number; lng: number }[], cities: City[]): City | null {
  if (points.length === 0) return null;
  const counts = new Map<string, number>();
  let outside = 0;
  for (const p of points) {
    const c = cityForPoint(p, cities);
    if (c) counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
    else outside++;
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const many = cities.find((c) => c.is_multi) ?? null;
  if (ranked.length === 0) return many;
  const [topId, topN] = ranked[0];
  if (topN / points.length >= 0.7) return cities.find((c) => c.id === topId) ?? null;
  if (ranked.length > 1 || outside > 0) return many;
  return cities.find((c) => c.id === topId) ?? null;
}

/** The city to start someone in: their home city, else Los Angeles (the launch city), else the first open one. */
export function defaultCity(cities: City[], homeCityId?: string | null): City | undefined {
  return (
    cities.find((c) => c.id === homeCityId) ??
    cities.find((c) => c.slug === "los-angeles") ??
    cities.find((c) => c.is_launched && !c.is_multi) ??
    cities[0]
  );
}
