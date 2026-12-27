/**
 * Parser for Google Takeout "Saved" place lists (one CSV per list, e.g.
 * "Want to go.csv"). Columns seen in the wild: Title, Note, URL, Tags, Comment.
 * The slow but official way to import; google-maps-list.ts reads Maps directly.
 */

export type TakeoutRow = {
  title: string;
  note: string;
  url: string;
  /** Coordinates when the URL carries them (dropped pins, "@lat,lng"). */
  lat: number | null;
  lng: number | null;
};

/** RFC 4180 CSV: quoted fields, doubled quotes, CRLF or LF, newlines in quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const COORD_PATTERNS = [/[@/](-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/, /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/, /[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/];

export function coordsFromUrl(url: string): { lat: number; lng: number } | null {
  for (const re of COORD_PATTERNS) {
    const m = decodeURIComponent(url).match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat, lng };
    }
  }
  return null;
}

/** Name from a /maps/place/<Name>/... URL, for rows with an empty Title. */
function nameFromUrl(url: string): string {
  const m = url.match(/\/maps\/place\/([^/?]+)/);
  return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : "";
}

export function parseTakeoutCsv(text: string): TakeoutRow[] {
  const rows = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ""));
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);
  const iTitle = idx("title");
  const iUrl = idx("url");
  if (iTitle === -1 && iUrl === -1) throw new Error("This doesn't look like a Google Takeout saved list (no Title or URL column).");
  const iNote = idx("note");
  const iComment = idx("comment");

  const out: TakeoutRow[] = [];
  for (const r of rows.slice(1)) {
    const url = (r[iUrl] ?? "").trim();
    const title = ((iTitle >= 0 ? r[iTitle] : "") || nameFromUrl(url)).trim();
    if (!title && !url) continue;
    const note = [iNote >= 0 ? r[iNote] : "", iComment >= 0 ? r[iComment] : ""]
      .map((s) => (s ?? "").trim())
      .filter(Boolean)
      .join(" · ")
      .replace(/\s*[\r\n]+\s*/g, " ")
      .slice(0, 280);
    const coords = coordsFromUrl(url);
    out.push({ title: title || "Dropped pin", note, url, lat: coords?.lat ?? null, lng: coords?.lng ?? null });
  }
  return out;
}

/** "Want to go.csv" -> "Want to go" */
export function listNameFromFilename(filename: string): string {
  return filename.replace(/\.csv$/i, "").replace(/[_]+/g, " ").trim() || "Imported list";
}

/** Google Takeout's built-in lists, by file name: "Favorite places.csv", "Want to go.csv". */
export function builtInListFor(filename: string): "favorites" | "want_to_go" | null {
  const n = filename
    .replace(/\.csv$/i, "")
    .replace(/\s*\(\d+\)$/, "")
    .toLowerCase()
    .replace(/[^a-z ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (/^favou?rites?( places)?$/.test(n)) return "favorites";
  if (n === "want to go") return "want_to_go";
  return null;
}
