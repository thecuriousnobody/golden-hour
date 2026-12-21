/**
 * Minimal error monitoring with no vendor lock-in.
 *
 * reportError() always writes one structured JSON line to the function logs
 * (visible in Vercel Logs / log drains) and, when MONITOR_WEBHOOK_URL is set,
 * also POSTs it as JSON ({text, ...}) — works with a Slack/Discord incoming
 * webhook or any HTTP collector. Swap for Sentry later if wanted; call sites
 * won't change.
 */

export interface MonitorEvent {
  route: string;
  tester?: string;
  message: string;
  stack?: string;
  extra?: Record<string, unknown>;
}

let lastSent = 0;

export async function reportError(route: string, err: unknown, ctx: { tester?: string; extra?: Record<string, unknown> } = {}) {
  const e = err instanceof Error ? err : new Error(String(err));
  const evt: MonitorEvent = {
    route,
    tester: ctx.tester,
    message: e.message,
    stack: e.stack?.split("\n").slice(0, 6).join("\n"),
    extra: ctx.extra,
  };
  console.error(JSON.stringify({ level: "error", ts: new Date().toISOString(), ...evt }));

  const url = process.env.MONITOR_WEBHOOK_URL;
  // Throttle outbound alerts to one per 10s per instance so an outage loop
  // can't flood the channel.
  if (!url || Date.now() - lastSent < 10_000) return;
  lastSent = Date.now();
  try {
    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: `Golden Hour error in ${route}${evt.tester ? ` (${evt.tester})` : ""}: ${evt.message}`,
        ...evt,
      }),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    /* monitoring must never throw */
  }
}
