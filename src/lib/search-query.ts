import type { City } from "@/lib/types";
import { cityAliases } from "@/lib/city-guess";

const STOP = new Set(
  "a an and the in on at of for to with near best top good great my our your list lists place places spot spots guide".split(" "),
);

function norm(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** "brunch los angeles" -> city Los Angeles + words ["brunch"]. Plurals are trimmed so "tacos" finds "taco". */
export function parseSearch(q: string, cities: City[]): { city: City | null; words: string[] } {
  let text = ` ${norm(q)} `;
  let city: City | null = null;
  // Longest names first so "new york" wins over "ny".
  const names = cities
    .filter((c) => !c.is_multi)
    .flatMap((c) => [c.name, ...cityAliases(c.slug)].map((n) => ({ c, n: norm(n) })))
    .filter((x) => x.n)
    .sort((a, b) => b.n.length - a.n.length);
  for (const { c, n } of names) {
    if (text.includes(` ${n} `)) {
      city = c;
      text = text.replace(` ${n} `, " ");
      break;
    }
  }
  const words = [
    ...new Set(
      text
        .split(" ")
        .filter((w) => w && !STOP.has(w))
        .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w)),
    ),
  ].slice(0, 8);
  return { city, words };
}
