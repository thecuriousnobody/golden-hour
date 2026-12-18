/**
 * One guard for every paid API route: body-size cap -> signed-token auth ->
 * durable per-tester rate limit -> daily spend caps (per tester + global).
 *
 * Spend is metered in abstract "units" so one knob covers Anthropic, Sarvam
 * and Twilio. Rough cost weights are set per route (dispatch is the heaviest
 * because it can fan out to Claude + tools + WhatsApp). Tune via env:
 *   SPEND_UNITS_PER_TESTER_DAILY (default 300)
 *   SPEND_UNITS_GLOBAL_DAILY     (default 3000)
 * These are a software backstop. Also set hard budgets in the Anthropic,
 * Sarvam and Twilio consoles — those are the real money limits.
 */
import { corsHeaders } from "@/lib/cors";
import { authConfigured, verifyToken } from "@/lib/server/auth";
import { incrBy, isDurable } from "@/lib/server/store";
import { checkBodySize, payloadTooLargeResponse } from "@/lib/rate-limit";

export interface GuardOpts {
  /** route key, e.g. "dispatch" */
  key: string;
  maxPerMin: number;
  maxBodyBytes: number;
  /** spend weight charged per call */
  units: number;
}

export type GuardResult =
  | { ok: true; tester: string }
  | { ok: false; response: Response };

function fail(req: Request, status: number, error: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}): GuardResult {
  return {
    ok: false,
    response: new Response(JSON.stringify({ error, ...extra }), {
      status,
      headers: { "Content-Type": "application/json", ...headers, ...corsHeaders(req) },
    }),
  };
}

function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);

export async function guard(req: Request, o: GuardOpts): Promise<GuardResult> {
  const size = checkBodySize(req, o.maxBodyBytes);
  if (!size.ok) return { ok: false, response: payloadTooLargeResponse(req, size.size, o.maxBodyBytes) };

  // --- auth ---------------------------------------------------------------
  let tester: string;
  if (!authConfigured()) {
    // Fail CLOSED in production; allow a dev identity locally.
    if (process.env.NODE_ENV === "production") {
      return fail(req, 503, "Service not configured.");
    }
    tester = "dev";
  } else {
    const h = req.headers.get("authorization") ?? "";
    const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
    const payload = token ? await verifyToken(token) : null;
    if (!payload) return fail(req, 401, "Unauthorized. Enter your tester invite code.", { code: "unauthorized" });
    tester = payload.t;
  }

  // --- per-minute rate limit (durable when Upstash is configured) ----------
  const minute = Math.floor(Date.now() / 60_000);
  const who = `${tester}:${clientIp(req)}`;
  const n = await incrBy(`rl:${o.key}:${who}:${minute}`, 1, 70);
  if (n > o.maxPerMin) {
    return fail(req, 429, "Rate limit exceeded. Slow down for a moment.", { retryAfterSec: 30 }, { "Retry-After": "30" });
  }

  // --- daily spend caps ----------------------------------------------------
  const day = new Date().toISOString().slice(0, 10);
  const perTester = num(process.env.SPEND_UNITS_PER_TESTER_DAILY, 300);
  const global = num(process.env.SPEND_UNITS_GLOBAL_DAILY, 3000);
  const [t, g] = await Promise.all([
    incrBy(`spend:t:${tester}:${day}`, o.units, 26 * 3600),
    incrBy(`spend:g:${day}`, o.units, 26 * 3600),
  ]);
  if (g > global) {
    return fail(req, 429, "Daily service budget reached. Use the offline emergency card and call 108/112.", { code: "budget_global" }, { "Retry-After": "3600" });
  }
  if (t > perTester) {
    return fail(req, 429, "Your daily test allowance is used up. Call 108/112 in a real emergency.", { code: "budget_tester" }, { "Retry-After": "3600" });
  }

  return { ok: true, tester };
}

export { isDurable };
