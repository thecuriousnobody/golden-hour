/**
 * Signed app tokens for the supervised beta.
 *
 * Flow: a tester enters a personal invite code in the app -> POST
 * /api/session verifies it against BETA_INVITE_CODES and returns a token
 * signed with APP_TOKEN_SECRET (HMAC-SHA256). Every other API route requires
 * `Authorization: Bearer <token>`. Tokens expire (default 30 days) and carry
 * the tester id, which keys rate limits, spend caps and session logs.
 *
 * BETA_INVITE_CODES format:  "code1:Tester A,code2:Tester B"
 * (the label after the colon is only used in logs; keep real names out if you
 * prefer — "T01,T02,..." works too).
 */

const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlToBytes(s: string): Uint8Array {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

export function authConfigured(): boolean {
  return Boolean(process.env.APP_TOKEN_SECRET);
}

export interface TokenPayload {
  /** tester id / label */
  t: string;
  /** expiry, epoch seconds */
  exp: number;
}

export async function issueToken(tester: string, ttlSec = 30 * 24 * 3600): Promise<string> {
  const secret = process.env.APP_TOKEN_SECRET;
  if (!secret) throw new Error("APP_TOKEN_SECRET not set");
  const payload: TokenPayload = { t: tester, exp: Math.floor(Date.now() / 1000) + ttlSec };
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}

export async function verifyToken(token: string): Promise<TokenPayload | null> {
  const secret = process.env.APP_TOKEN_SECRET;
  if (!secret) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      b64urlToBytes(sig) as BufferSource,
      enc.encode(body)
    );
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(body))) as TokenPayload;
    if (!payload.t || typeof payload.exp !== "number") return null;
    if (payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Constant-ish time compare for invite codes. */
function safeEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Returns the tester label for a valid invite code, else null. */
export function lookupInviteCode(code: string): string | null {
  const raw = process.env.BETA_INVITE_CODES ?? "";
  const c = code.trim();
  if (!c) return null;
  for (const entry of raw.split(",")) {
    const [k, ...rest] = entry.split(":");
    if (k && safeEq(k.trim(), c)) return rest.join(":").trim() || k.trim();
  }
  return null;
}
