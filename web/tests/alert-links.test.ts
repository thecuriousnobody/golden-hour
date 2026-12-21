import { afterEach, describe, expect, it, vi } from "vitest";
import { alertMode, buildAlertText, deliveryFor, smsLink, waLink } from "@/lib/alert-links";
import { sendWhatsApp } from "@/lib/tools/send-whatsapp";

type Exec = (a: Record<string, unknown>, o: unknown) => Promise<Record<string, unknown>>;
const run = (a: Record<string, unknown>) => (sendWhatsApp.execute as unknown as Exec)(a, { toolCallId: "t", messages: [] });
const base = { recipientName: "Mother", recipientPhone: "98123 45678", body: "b", summary: "Chest pain", severity: "CRITICAL", location: "MG Road", callerName: "Asha", callerPhone: "+919800000000" };

afterEach(() => { delete process.env.ALERT_MODE; vi.unstubAllGlobals(); });

describe("alert links", () => {
  it("builds wa.me and sms links", () => {
    expect(waLink("+91 98123-45678", "hi there")).toBe("https://wa.me/919812345678?text=hi%20there");
    expect(smsLink("+919812345678", "a b")).toBe("sms:+919812345678?body=a%20b");
  });
  it("routes roles per mode, never contacting outside parties in links mode", () => {
    expect(deliveryFor("twilio", "hospital")).toBe("twilio");
    expect(deliveryFor("links", "family")).toBe("link");
    expect(deliveryFor("links", "hospital")).toBe("in_app");
    expect(deliveryFor("hybrid", "family")).toBe("link");
    expect(deliveryFor("hybrid", "ambulance")).toBe("twilio");
    expect(alertMode({} as NodeJS.ProcessEnv)).toBe("twilio");
  });
  it("text includes location, callback and the disclaimer", () => {
    const t = buildAlertText({ recipientName: "Mom", summary: "x", location: "L", callerPhone: "+91", callerName: "A" });
    expect(t).toContain("not a medical diagnosis");
    expect(t).toContain("Location: L");
  });
});

describe("sendWhatsApp tool in links mode", () => {
  it("family: returns ready_to_send links and makes no network call", async () => {
    process.env.ALERT_MODE = "links";
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const r = await run({ ...base, recipientType: "family" });
    expect(r.sent).toBe(false);
    expect(r.status).toBe("ready_to_send");
    expect(String(r.message)).toContain("NOT SENT YET");
    expect((r._card as { links: { whatsapp: string } }).links.whatsapp).toContain("https://wa.me/919812345678");
    expect(f).not.toHaveBeenCalled();
  });
  it("hospital: in_app only, nobody contacted", async () => {
    process.env.ALERT_MODE = "links";
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const r = await run({ ...base, recipientType: "hospital", recipientName: "Apollo", recipientPhone: "+918026304050" });
    expect(r.status).toBe("in_app");
    expect(r.sent).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});
