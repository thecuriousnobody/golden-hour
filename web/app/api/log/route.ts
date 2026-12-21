/** Client -> server event/error beacon for tester sessions (authed, tiny). */
import { corsHeaders, preflightResponse } from "@/lib/cors";
import { guard } from "@/lib/server/guard";
import { logEvent, maskPhone } from "@/lib/server/session-log";

export async function OPTIONS(req: Request) {
  return preflightResponse(req);
}

export async function POST(req: Request) {
  const g = await guard(req, { key: "log", maxPerMin: 60, maxBodyBytes: 4 * 1024, units: 0 });
  if (!g.ok) return g.response;
  try {
    const b = (await req.json()) as { type?: string; message?: string; data?: Record<string, unknown> };
    await logEvent({
      type: b.type === "client_error" ? "client_error" : "client_event",
      tester: g.tester,
      message: maskPhone(String(b.message ?? "").slice(0, 500)),
      data: b.data ? JSON.parse(maskPhone(JSON.stringify(b.data).slice(0, 1500))) : undefined,
    });
  } catch {
    /* ignore malformed beacons */
  }
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}
