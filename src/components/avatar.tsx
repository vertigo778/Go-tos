import { initials } from "@/lib/format";

const TINTS = [
  ["#FFEDD5", "#9A3412"],
  ["#DBEAFE", "#1E40AF"],
  ["#DCFCE7", "#166534"],
  ["#F3E8FF", "#6B21A8"],
  ["#FEF9C3", "#854D0E"],
  ["#F3F2EE", "#16181D"],
];

function tint(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

export function Avatar({ name, url, size = 40, seed }: { name: string; url?: string | null; size?: number; seed?: string }) {
  const [bg, fg] = tint(seed ?? name);
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.36)) };
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" width={size} height={size} className="rounded-full object-cover shrink-0" style={style} />;
  }
  return (
    <span
      aria-hidden
      className="rounded-full shrink-0 inline-flex items-center justify-center font-bold"
      style={{ ...style, background: bg, color: fg }}
    >
      {initials(name)}
    </span>
  );
}
