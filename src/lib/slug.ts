/** "My LA taco go-tos!" -> "my-la-taco-go-tos" (max 60 chars, ascii only). */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "") || "list";
}

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

/** Short random suffix so slugs stay unique without a lookup. */
export function shortId(length = 4): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

export function listSlug(title: string): string {
  return `${slugify(title)}-${shortId()}`;
}
