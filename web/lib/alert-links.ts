/**
 * Alert delivery that does NOT depend on Meta/Twilio business verification.
 *
 *  ALERT_MODE=twilio  (default) every role goes through Twilio (sandbox or production templates)
 *  ALERT_MODE=links   no server-side sending at all: family/other get tap-to-send WhatsApp/SMS
 *                     links built from the caller's own phone; hospital/ambulance/nurse are shown
 *                     in-app only (no outside party is contacted)
 *  ALERT_MODE=hybrid  family/other -> tap-to-send links; hospital/ambulance/nurse -> Twilio
 *                     (sandbox supervisors via DEMO_WHATSAPP_* overrides)
 *
 * wa.me and sms: links open the caller's OWN WhatsApp / SMS app prefilled; the caller taps Send.
 * No account, no template approval, no 24h window, no per-message fee from us.
 */

export type AlertMode = "twilio" | "links" | "hybrid";
export type AlertRole = "hospital" | "ambulance" | "nurse" | "family" | "other";

export function alertMode(env: NodeJS.ProcessEnv = process.env): AlertMode {
  const m = env.ALERT_MODE?.toLowerCase();
  return m === "links" || m === "hybrid" ? m : "twilio";
}

/** "link" = tap-to-send link, "twilio" = server sends, "in_app" = display only (nobody contacted). */
export function deliveryFor(mode: AlertMode, role: AlertRole): "link" | "twilio" | "in_app" {
  const personal = role === "family" || role === "other";
  if (mode === "twilio") return "twilio";
  if (personal) return "link";
  return mode === "hybrid" ? "twilio" : "in_app";
}

const digits = (p: string) => p.replace(/\D/g, "");

/** https://wa.me/<number>?text=…  — number in international format, digits only. */
export function waLink(phoneE164: string, text: string): string {
  return `https://wa.me/${digits(phoneE164)}?text=${encodeURIComponent(text)}`;
}

/** sms:+91…?body=…  (Android and modern iOS both accept ?body=). */
export function smsLink(phoneE164: string, text: string): string {
  return `sms:${phoneE164.startsWith("+") ? phoneE164 : `+${digits(phoneE164)}`}?body=${encodeURIComponent(text)}`;
}

export function mapsLink(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export interface AlertTextInput {
  recipientName: string;
  callerName?: string;
  callerPhone?: string;
  summary: string;
  severity?: string;
  location?: string;
}

/** Plain, short, line-broken text that reads well in a chat bubble. */
export function buildAlertText(i: AlertTextInput): string {
  const lines = [
    `Hi ${i.recipientName}, this is an automated Golden Hour alert${i.callerName ? ` from ${i.callerName}` : ""}.`,
    `Situation: ${i.summary}`,
    i.severity ? `Severity: ${i.severity}` : "",
    i.location ? `Location: ${i.location}` : "",
    i.callerPhone ? `Call back: ${i.callerPhone}` : "",
    "AI-assisted triage, not a medical diagnosis. If life is at risk call 108 or 112.",
  ];
  return lines.filter(Boolean).join("\n");
}
