/**
 * Tiny counter store used by the API guard (rate limits + spend caps).
 *
 * - If UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN are set (Vercel
 *   Marketplace "Upstash Redis" injects KV_REST_API_URL / KV_REST_API_TOKEN,
 *   which we also accept) counters are durable and shared across every
 *   serverless instance and region.
 * - Otherwise it falls back to an in-process Map. That is per-instance only,
 *   so it is fine for local dev but NOT a real cap in production. `isDurable()`
 *   lets the guard and the health check surface that.
 */

const REST_URL = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const REST_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

const mem = new Map<string, { n: number; exp: number }>();

export function isDurable(): boolean {
  return Boolean(REST_URL && REST_TOKEN);
}

function memIncrBy(key: string, by: number, ttlSec: number): number {
  const now = Date.now();
  const cur = mem.get(key);
  if (!cur || cur.exp <= now) {
    mem.set(key, { n: by, exp: now + ttlSec * 1000 });
    if (mem.size > 10_000) {
      for (const [k, v] of mem) if (v.exp <= now) mem.delete(k);
    }
    return by;
  }
  cur.n += by;
  return cur.n;
}

/**
 * Atomically add `by` to `key` (creating it with a TTL if new) and return the
 * new total. Never throws: on a store outage it degrades to the in-memory
 * counter so a Redis blip can't take the emergency flow down.
 */
export async function incrBy(key: string, by: number, ttlSec: number): Promise<number> {
  if (!isDurable()) return memIncrBy(key, by, ttlSec);
  try {
    const res = await fetch(`${REST_URL}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${REST_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCRBY", key, String(by)],
        ["EXPIRE", key, String(ttlSec), "NX"],
      ]),
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) throw new Error(`store HTTP ${res.status}`);
    const out = (await res.json()) as { result?: number }[];
    const n = out?.[0]?.result;
    if (typeof n !== "number") throw new Error("store bad reply");
    return n;
  } catch (err) {
    console.error("[store] durable counter failed, using memory:", (err as Error).message);
    return memIncrBy(key, by, ttlSec);
  }
}

/**
 * Append a JSON line to a capped list (used for tester session logs).
 * Durable when Upstash is configured; otherwise logged to stdout only (the
 * function logs remain the record) with a small in-memory tail for dev.
 */
const memLists = new Map<string, string[]>();

export async function pushLog(key: string, value: string, ttlSec: number, cap = 2000): Promise<void> {
  if (!isDurable()) {
    const l = memLists.get(key) ?? [];
    l.push(value);
    if (l.length > cap) l.shift();
    memLists.set(key, l);
    return;
  }
  try {
    await fetch(`${REST_URL}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${REST_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["RPUSH", key, value],
        ["LTRIM", key, String(-cap), "-1"],
        ["EXPIRE", key, String(ttlSec)],
      ]),
      signal: AbortSignal.timeout(1500),
    });
  } catch (err) {
    console.error("[store] pushLog failed:", (err as Error).message);
  }
}

export async function readLog(key: string, max = 500): Promise<string[]> {
  if (!isDurable()) return (memLists.get(key) ?? []).slice(-max);
  try {
    const res = await fetch(`${REST_URL}/lrange/${encodeURIComponent(key)}/${-max}/-1`, {
      headers: { Authorization: `Bearer ${REST_TOKEN}` },
      signal: AbortSignal.timeout(3000),
    });
    const data = (await res.json()) as { result?: string[] };
    return data.result ?? [];
  } catch {
    return [];
  }
}
