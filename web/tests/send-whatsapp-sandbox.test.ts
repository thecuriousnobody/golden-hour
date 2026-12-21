import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendWhatsApp } from "@/lib/tools/send-whatsapp";

type Exec = (a: Record<string, unknown>, o: unknown) => Promise<Record<string, unknown>>;
const run = (a: Record<string, unknown>) => (sendWhatsApp.execute as unknown as Exec)(a, { toolCallId: "t", messages: [] });
const args = { recipientType: "family", recipientName: "Mother", recipientPhone: "98123 45678", body: "Test alert" };
const ENV_KEYS = ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_WHATSAPP_FROM", "TWILIO_WHATSAPP_MODE", "DEMO_WHATSAPP_OVERRIDE_TO", "DEMO_WHATSAPP_FAMILY_TO", "DEFAULT_COUNTRY_CODE"];
let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
});
afterEach(() => {
  for (const k of ENV_KEYS) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]);
  vi.unstubAllGlobals();
});

describe("sendWhatsApp — sandbox path (no real network)", () => {
  it("mocks and never calls fetch without Twilio credentials", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    const r = await run(args);
    expect(r.mocked).toBe(true);
    expect(f).not.toHaveBeenCalled();
    expect(r.to).toBe("+919812345678"); // +91 default from region
  });

  it("posts a correct sandbox request to Twilio", async () => {
    process.env.TWILIO_ACCOUNT_SID = "ACtest";
    process.env.TWILIO_AUTH_TOKEN = "tok";
    const f = vi.fn(async () => new Response(JSON.stringify({ sid: "SM123" }), { status: 201 }));
    vi.stubGlobal("fetch", f);
    const r = await run(args);
    expect(r.sent).toBe(true);
    expect(r.sid).toBe("SM123");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("ACtest:tok").toString("base64")}`);
    const p = new URLSearchParams(init.body as string);
    expect(p.get("From")).toBe("whatsapp:+14155238886");
    expect(p.get("To")).toBe("whatsapp:+919812345678");
    expect(p.get("Body")).toBe("Test alert");
    expect(p.get("ContentSid")).toBeNull();
  });

  it("routes to the demo override phone with a visible prefix", async () => {
    process.env.TWILIO_ACCOUNT_SID = "ACtest";
    process.env.TWILIO_AUTH_TOKEN = "tok";
    process.env.DEMO_WHATSAPP_OVERRIDE_TO = "+919000000001";
    const f = vi.fn(async () => new Response(JSON.stringify({ sid: "SM9" }), { status: 201 }));
    vi.stubGlobal("fetch", f);
    await run(args);
    const p = new URLSearchParams((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(p.get("To")).toBe("whatsapp:+919000000001");
    expect(p.get("Body")).toContain("[Demo: → FAMILY Mother (+919812345678)]");
  });

  it("reports failure honestly when Twilio rejects", async () => {
    process.env.TWILIO_ACCOUNT_SID = "ACtest";
    process.env.TWILIO_AUTH_TOKEN = "tok";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("63015 not joined sandbox", { status: 400 })));
    const r = await run(args);
    expect(r.sent).toBe(false);
    expect(String(r.error)).toContain("63015");
  });
});
