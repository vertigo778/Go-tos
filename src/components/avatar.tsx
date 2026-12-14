import { initials } from "@/lib/format";

const TINTS = [
  ["#3d2414", "#fdba8c"],
  ["#172a46", "#a5c8ff"],
  ["#143a2b", "#86efbf"],
  ["#2e1d45", "#d8b4fe"],
  ["#3a3112", "#fde68a"],
  ["#262d29", "#e9f0eb"],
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
