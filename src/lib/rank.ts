/** Hacker-News-style gravity: newer lists with fewer votes can outrank old ones. */
export function hotRank(score: number, publishedAt: string | null, now = Date.now()): number {
  const hours = publishedAt ? (now - new Date(publishedAt).getTime()) / 3.6e6 : 0;
  return (Math.max(score, 0) + 1) / Math.pow(hours + 2, 1.5);
}
