/**
 * Builds the Twilio WhatsApp request for either mode.
 *
 *  - sandbox (default): free-form Body, From = sandbox number. Works only for
 *    numbers that joined the sandbox.
 *  - production: business-initiated messages MUST use a Meta-approved template,
 *    sent via Twilio Content API (ContentSid + ContentVariables). One template
 *    per recipient role, SIDs in TWILIO_CONTENT_SID_{HOSPITAL,AMBULANCE,NURSE,FAMILY}.
 *    Sender is TWILIO_MESSAGING_SERVICE_SID (preferred) or TWILIO_WHATSAPP_FROM.
 *
 * Template variable contract (keep in sync with docs/beta/whatsapp-templates.md):
 *   {{1}} recipient name  {{2}} patient/situation summary  {{3}} severity
 *   {{4}} location (text + maps link)  {{5}} caller name  {{6}} caller phone
 */

export type Role = "hospital" | "ambulance" | "nurse" | "family" | "other";

export interface PayloadInput {
  role: Role;
  to: string; // E.164
  recipientName: string;
  body: string;
  summary?: string;
  severity?: string;
  location?: string;
  callerName?: string;
  callerPhone?: string;
}

export type WhatsAppMode = "sandbox" | "production";

export function whatsappMode(env: NodeJS.ProcessEnv = process.env): WhatsAppMode {
  return env.TWILIO_WHATSAPP_MODE?.toLowerCase() === "production" ? "production" : "sandbox";
}

/** Template variables may not contain newlines/tabs or runs of 4+ spaces. */
export function cleanVar(s: string | undefined, max = 280): string {
  const t = (s ?? "").replace(/[\r\n\t]+/g, " ").replace(/ {4,}/g, "   ").trim();
  return (t || "Not provided").slice(0, max);
}

export function contentSidFor(role: Role, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const r = role === "other" ? "FAMILY" : role.toUpperCase();
  return env[`TWILIO_CONTENT_SID_${r}`]?.trim() || undefined;
}

export interface TwilioRequest {
  params: Record<string, string>;
  mode: WhatsAppMode;
  /** true when production was requested but no template SID exists for the role */
  templateMissing?: boolean;
}

export function buildTwilioRequest(i: PayloadInput, env: NodeJS.ProcessEnv = process.env): TwilioRequest {
  const mode = whatsappMode(env);
  const to = `whatsapp:${i.to}`;

  if (mode === "sandbox") {
    return {
      mode,
      params: { From: env.TWILIO_WHATSAPP_FROM ?? "whatsapp:+14155238886", To: to, Body: i.body },
    };
  }

  const sender: Record<string, string> = env.TWILIO_MESSAGING_SERVICE_SID
    ? { MessagingServiceSid: env.TWILIO_MESSAGING_SERVICE_SID }
    : { From: env.TWILIO_WHATSAPP_FROM ?? "" };

  const sid = contentSidFor(i.role, env);
  if (!sid) {
    // No approved template: free-form only delivers inside the 24h
    // customer-service window. Try it, but flag it so it is visible.
    return { mode, templateMissing: true, params: { ...sender, To: to, Body: i.body } };
  }
  return {
    mode,
    params: {
      ...sender,
      To: to,
      ContentSid: sid,
      ContentVariables: JSON.stringify({
        "1": cleanVar(i.recipientName, 60),
        "2": cleanVar(i.summary ?? i.body, 400),
        "3": cleanVar(i.severity, 30),
        "4": cleanVar(i.location, 200),
        "5": cleanVar(i.callerName, 60),
        "6": cleanVar(i.callerPhone, 20),
      }),
    },
  };
}
