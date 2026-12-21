import { tool } from "ai";
import { z } from "zod";
import { REGION } from "@/lib/region";
import { buildTwilioRequest, type PayloadInput } from "@/lib/tools/whatsapp-payload";
import { alertMode, buildAlertText, deliveryFor, smsLink, waLink } from "@/lib/alert-links";

type Recipient = "hospital" | "ambulance" | "nurse" | "family" | "other";

interface SendResult {
  sent: boolean;
  recipientType: Recipient;
  to: string;
  sid?: string;
  mocked?: boolean;
  error?: string;
  /** set for non-Twilio delivery: "ready_to_send" (caller taps) or "in_app" (nobody contacted) */
  status?: string;
  message?: string;
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits;
  // Default country code from env (1 = US, 91 = India). Default US.
  const cc = process.env.DEFAULT_COUNTRY_CODE ?? REGION.countryCode;
  if (digits.length === 10) return `+${cc}${digits}`;
  return `+${digits}`;
}

async function twilioSend(input: PayloadInput): Promise<{ sid?: string; error?: string; templateMissing?: boolean }> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;

  if (!sid || !token) {
    return { error: "TWILIO not configured" };
  }

  try {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`;
    const auth = Buffer.from(`${sid}:${token}`).toString("base64");
    const req = buildTwilioRequest(input);
    const params = new URLSearchParams(req.params);

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    if (!res.ok) {
      const errText = await res.text();
      return { error: `Twilio HTTP ${res.status}: ${errText}` };
    }

    const data = (await res.json()) as { sid: string };
    return { sid: data.sid, templateMissing: req.templateMissing };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

export const sendWhatsApp = tool({
  description:
    "Send a WhatsApp alert to a single recipient (hospital, ambulance dispatch, on-call nurse, or family). Call this in PARALLEL — multiple invocations in the same response — to fan out to all four parties simultaneously. Falls back to mock-mode (logs only) when Twilio credentials are absent, so it's safe to call in development.",
  inputSchema: z.object({
    recipientType: z
      .enum(["hospital", "ambulance", "nurse", "family", "other"])
      .describe("Who is being notified"),
    recipientName: z.string().describe("Display name of the recipient"),
    recipientPhone: z.string().describe("Phone in any format — will be normalized to E.164"),
    body: z.string().describe("WhatsApp message body. Be concise and structured."),
    summary: z.string().optional().describe("One-line situation summary for the recipient (no line breaks). Used by approved production templates."),
    severity: z.string().optional().describe("CRITICAL, HIGH, MODERATE or LOW, from triage."),
    location: z.string().optional().describe("Human-readable location plus a maps link if available."),
    callerName: z.string().optional().describe("Caller's name."),
    callerPhone: z.string().optional().describe("Caller's callback phone number."),
  }),
  execute: async ({ recipientType, recipientName, recipientPhone, body, summary, severity, location, callerName, callerPhone }): Promise<SendResult & { _card: unknown }> => {
    const intendedTo = normalizePhone(recipientPhone);

    // Delivery that does not need Meta/Twilio: see lib/alert-links.ts (ALERT_MODE).
    const delivery = deliveryFor(alertMode(), recipientType);
    if (delivery !== "twilio") {
      const text = buildAlertText({
        recipientName,
        callerName,
        callerPhone,
        summary: summary ?? body,
        severity,
        location,
      });
      const base = { sentAt: new Date().toISOString(), recipientType, recipientName, to: intendedTo, body: text };
      if (delivery === "link") {
        return {
          sent: false,
          recipientType,
          to: intendedTo,
          status: "ready_to_send",
          message:
            "NOT SENT YET. The alert is prepared; the caller must tap the WhatsApp or SMS button on screen to send it. Do not tell the caller it was sent.",
          _card: { type: "whatsapp_dispatch", ...base, status: "ready_to_send", links: { whatsapp: waLink(intendedTo, text), sms: smsLink(intendedTo, text) } },
        };
      }
      return {
        sent: false,
        recipientType,
        to: intendedTo,
        status: "in_app",
        message:
          "NOT SENT. Beta mode: no outside party is contacted. The alert is only shown on screen for the supervisor. Do not tell the caller this recipient was notified.",
        _card: { type: "whatsapp_dispatch", ...base, status: "in_app" },
      };
    }

    // Demo overrides — two layers, most specific first:
    //   1. Per-role: DEMO_WHATSAPP_HOSPITAL_TO / _AMBULANCE_TO / _NURSE_TO /
    //      _FAMILY_TO route a specific recipient role to a specific real phone
    //      (e.g. hospital → Rajeev, ambulance → Trinity for a live demo).
    //   2. Global: DEMO_WHATSAPP_OVERRIDE_TO routes EVERY role to one phone so
    //      a single tester sees the whole fan-out.
    // Both exist because the Twilio WhatsApp sandbox only delivers to numbers
    // that have joined it — we can't hit arbitrary recipient numbers.
    const roleOverride: Partial<Record<Recipient, string | undefined>> = {
      hospital: process.env.DEMO_WHATSAPP_HOSPITAL_TO,
      ambulance: process.env.DEMO_WHATSAPP_AMBULANCE_TO,
      nurse: process.env.DEMO_WHATSAPP_NURSE_TO,
      family: process.env.DEMO_WHATSAPP_FAMILY_TO,
    };
    const overrideRaw =
      roleOverride[recipientType]?.trim() ||
      process.env.DEMO_WHATSAPP_OVERRIDE_TO?.trim();
    const override = overrideRaw || undefined;
    const to = override ? normalizePhone(override) : intendedTo;
    const finalBody = override
      ? `[Demo: → ${recipientType.toUpperCase()} ${recipientName} (${intendedTo})]\n\n${body}`
      : body;

    const { sid, error, templateMissing } = await twilioSend({
      role: recipientType,
      to,
      recipientName,
      body: finalBody,
      summary,
      severity,
      location,
      callerName,
      callerPhone,
    });
    if (templateMissing) {
      console.warn(`[sendWhatsApp] production mode but no approved template SID for ${recipientType}; sent free-form (only delivers inside the 24h window)`);
    }

    const result: SendResult =
      sid !== undefined
        ? { sent: true, recipientType, to, sid }
        : error?.includes("TWILIO not configured")
        ? { sent: true, recipientType, to, mocked: true }
        : { sent: false, recipientType, to, error };

    if (result.mocked) {
      console.log(
        `[sendWhatsApp:MOCK] → ${recipientType} (${recipientName} @ ${to})\n${body}\n`
      );
    } else if (result.sent) {
      console.log(`[sendWhatsApp] sent to ${recipientType} ${to} (sid=${result.sid})`);
    } else {
      console.error(`[sendWhatsApp] FAILED to ${recipientType} ${to}: ${result.error}`);
    }

    return {
      ...result,
      _card: {
        type: "whatsapp_dispatch",
        recipientType,
        recipientName,
        to,
        intendedTo: override ? intendedTo : undefined,
        body: finalBody,
        status: result.sent ? (result.mocked ? "mocked" : "sent") : "failed",
        error: result.error,
        sentAt: new Date().toISOString(),
      },
    };
  },
});
