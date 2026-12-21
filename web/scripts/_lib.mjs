// Shared helpers for the live eval scripts. Env: BASE (default http://localhost:4005), CODE (invite code).
export const BASE = process.env.BASE ?? "http://localhost:4005";

export async function signIn() {
  const code = process.env.CODE;
  if (!code) throw new Error("Set CODE=<invite code> (and BASE=<preview url>)");
  const r = await fetch(`${BASE}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code }),
  });
  const j = await r.json();
  if (!r.ok || !j.token) throw new Error(`sign-in failed: ${r.status} ${JSON.stringify(j)}`);
  return j.token;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Normalised similarity 0..1 from Levenshtein distance on whitespace/punctuation-stripped text. */
export function similarity(a, b) {
  const clean = (s) => (s ?? "").toLowerCase().replace(/[\s\p{P}]+/gu, "");
  const x = clean(a), y = clean(b);
  if (!x.length && !y.length) return 1;
  const m = x.length, n = y.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

/** Paced fetch: the API allows ~20 dispatch calls/min per tester. */
export function pacer(minGapMs) {
  let last = 0;
  return async () => {
    const wait = last + minGapMs - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
  };
}
