import { describe, expect, it } from "vitest";
import { buildTwilioRequest, cleanVar, whatsappMode } from "@/lib/tools/whatsapp-payload";

const base = { role: "hospital" as const, to: "+919812345678", recipientName: "Apollo ER", body: "line1\nline2", summary: "Chest pain,\nsweating", severity: "CRITICAL", location: "MG Road https://maps.google.com/?q=12.97,77.59", callerName: "Asha", callerPhone: "+919800000000" };

describe("whatsapp payload", () => {
  it("defaults to sandbox free-form", () => {
    const r = buildTwilioRequest(base, {} as NodeJS.ProcessEnv);
    expect(r.mode).toBe("sandbox");
    expect(r.params.Body).toBe("line1\nline2");
    expect(r.params.ContentSid).toBeUndefined();
    expect(r.params.From).toBe("whatsapp:+14155238886");
  });
  it("production uses template + cleaned variables + messaging service", () => {
    const env = { TWILIO_WHATSAPP_MODE: "production", TWILIO_CONTENT_SID_HOSPITAL: "HXabc", TWILIO_MESSAGING_SERVICE_SID: "MGxyz" } as unknown as NodeJS.ProcessEnv;
    const r = buildTwilioRequest(base, env);
    expect(r.params.ContentSid).toBe("HXabc");
    expect(r.params.MessagingServiceSid).toBe("MGxyz");
    expect(r.params.Body).toBeUndefined();
    const v = JSON.parse(r.params.ContentVariables);
    expect(v["2"]).toBe("Chest pain, sweating");
    expect(v["3"]).toBe("CRITICAL");
    expect(Object.keys(v)).toEqual(["1", "2", "3", "4", "5", "6"]);
  });
  it("flags a missing template in production instead of silently using sandbox", () => {
    const r = buildTwilioRequest(base, { TWILIO_WHATSAPP_MODE: "production", TWILIO_WHATSAPP_FROM: "whatsapp:+911234567890" } as unknown as NodeJS.ProcessEnv);
    expect(r.templateMissing).toBe(true);
    expect(r.params.From).toBe("whatsapp:+911234567890");
  });
  it("cleans variables", () => {
    expect(cleanVar("a\n\nb\t c")).toBe("a b c");
    expect(cleanVar("")).toBe("Not provided");
    expect(whatsappMode({ TWILIO_WHATSAPP_MODE: "PRODUCTION" } as unknown as NodeJS.ProcessEnv)).toBe("production");
  });
});
