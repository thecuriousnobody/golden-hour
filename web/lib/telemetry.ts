/** Fire-and-forget client event/error beacon -> /api/log (never throws). */
import { apiUrl } from "@/lib/api-base";
import { authHeaders, getToken } from "@/lib/auth-client";

export function logClient(type: "client_error" | "client_event", message: string, data?: Record<string, unknown>) {
  if (!getToken()) return;
  try {
    void fetch(apiUrl("/api/log"), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ type, message, data }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* never throw from telemetry */
  }
}
