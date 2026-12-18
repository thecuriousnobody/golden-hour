/**
 * Tester session logging for the supervised beta. Each event is one JSON
 * line, written to the function logs AND (when Upstash is configured) a
 * per-tester per-day list kept 60 days so the team can review sessions.
 * Covered by the consent text in Onboarding. Phone numbers are masked.
 */
import { pushLog } from "@/lib/server/store";

export interface SessionEvent {
  type: string; // "dispatch" | "client_error" | "client_event" | ...
  tester: string;
  [k: string]: unknown;
}

export function maskPhone(s: string): string {
  return s.replace(/\+?\d[\d\s-]{7,}\d/g, (m) => `${m.replace(/\D/g, "").slice(0, 2)}******${m.replace(/\D/g, "").slice(-2)}`);
}

export async function logEvent(evt: SessionEvent): Promise<void> {
  const line = JSON.stringify({ ts: new Date().toISOString(), ...evt });
  console.log(`[session] ${line}`);
  const day = new Date().toISOString().slice(0, 10);
  await pushLog(`log:${evt.tester}:${day}`, line, 60 * 24 * 3600);
  await pushLog(`log:index:${day}`, evt.tester, 60 * 24 * 3600, 5000);
}
