export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const s = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return s.toUpperCase();
}

export function timeAgo(iso: string, now: Date = new Date()): string {
  const s = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} day${d === 1 ? "" : "s"} ago`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo} month${mo === 1 ? "" : "s"} ago`;
  const y = Math.round(mo / 12);
  return `${y} year${y === 1 ? "" : "s"} ago`;
}

export function priceLabel(level: number | null): string {
  if (level == null) return "";
  return level === 0 ? "Free" : "$".repeat(level);
}

export function placeMeta(p: { neighborhood: string | null; primary_type: string | null; price_level: number | null }): string {
  return [p.neighborhood, p.primary_type, priceLabel(p.price_level)].filter(Boolean).join(" · ");
}

export function compact(n: number): string {
  return n.toLocaleString("en-US");
}

/** Survival rate as a whole percent, or null when there's nothing to judge yet. */
export function survivalRate(surviving: number, total: number): number | null {
  if (total === 0) return null;
  return Math.round((surviving / total) * 100);
}
