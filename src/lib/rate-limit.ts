/**
 * Minimal fixed-window limiter. State lives in one server instance's memory,
 * so on serverless hosting it slows abuse but does not guarantee a hard limit.
 * Replace with a shared store (e.g. Postgres or Redis) before result day.
 */
const hits = new Map<string, { n: number; reset: number }>();

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const e = hits.get(key);
  if (!e || e.reset < now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    return true;
  }
  e.n++;
  return e.n <= max;
}
