/**
 * Client side of the beta auth: stores the signed app token and attaches it
 * to every API call. The token comes from POST /api/session (invite code).
 */
import { apiUrl } from "@/lib/api-base";

const KEY = "gh.token";
const TESTER_KEY = "gh.tester";

export function getToken(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function getTesterLabel(): string | null {
  try {
    return localStorage.getItem(TESTER_KEY);
  } catch {
    return null;
  }
}

export function clearToken() {
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem(TESTER_KEY);
  } catch {
    /* ignore */
  }
}

/** Headers to spread into any fetch to our API. */
export function authHeaders(): Record<string, string> {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/** Exchange an invite code for a token. Returns an error string on failure. */
export async function signIn(code: string): Promise<string | null> {
  try {
    const res = await fetch(apiUrl("/api/session"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = (await res.json()) as { token?: string; tester?: string; error?: string };
    if (!res.ok || !data.token) return data.error ?? `Sign-in failed (HTTP ${res.status})`;
    localStorage.setItem(KEY, data.token);
    localStorage.setItem(TESTER_KEY, data.tester ?? "");
    return null;
  } catch {
    return "Can't reach the server. Check your connection.";
  }
}
