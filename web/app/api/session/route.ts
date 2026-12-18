/**
 * Exchanges a tester's invite code for a signed app token.
 * Unauthenticated by nature, so it is the most tightly limited route:
 * 10 attempts / minute / IP (durable when Upstash is configured).
 */
import { corsHeaders, preflightResponse } from "@/lib/cors";
import { authConfigured, issueToken, lookupInviteCode } from "@/lib/server/auth";
import { incrBy } from "@/lib/server/store";
import { reportError } from "@/lib/server/monitor";

export async function OPTIONS(req: Request) {
  return preflightResponse(req);
}

export async function POST(req: Request) {
  const cors = corsHeaders(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors } });

  if (!authConfigured()) return json({ error: "Service not configured." }, 503);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const minute = Math.floor(Date.now() / 60_000);
  if ((await incrBy(`rl:session:${ip}:${minute}`, 1, 70)) > 10) {
    return json({ error: "Too many attempts. Wait a minute." }, 429);
  }

  try {
    const { code } = (await req.json()) as { code?: string };
    const tester = lookupInviteCode(String(code ?? "").slice(0, 64));
    if (!tester) return json({ error: "Invite code not recognised." }, 401);
    return json({ token: await issueToken(tester), tester });
  } catch (err) {
    await reportError("/api/session", err);
    return json({ error: "Bad request." }, 400);
  }
}
