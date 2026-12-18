import { beforeEach, describe, expect, it } from "vitest";
import { guard } from "@/lib/server/guard";
import { issueToken } from "@/lib/server/auth";

const opts = { key: "t", maxPerMin: 3, maxBodyBytes: 1000, units: 10 };
async function req(token?: string, tester = "T01") {
  const t = token ?? (await issueToken(tester));
  return new Request("http://x/api", { method: "POST", headers: { authorization: `Bearer ${t}`, "x-forwarded-for": `1.1.1.${tester}` } });
}

beforeEach(() => {
  process.env.APP_TOKEN_SECRET = "unit-test-secret";
  delete process.env.SPEND_UNITS_PER_TESTER_DAILY;
  delete process.env.SPEND_UNITS_GLOBAL_DAILY;
});

describe("api guard", () => {
  it("401s without a token", async () => {
    const r = await guard(new Request("http://x/api", { method: "POST" }), { ...opts, key: "a" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(401);
  });
  it("rate limits per tester per minute", async () => {
    const o = { ...opts, key: "rl", units: 0 };
    for (let i = 0; i < 3; i++) expect((await guard(await req(undefined, "R1"), o)).ok).toBe(true);
    const r = await guard(await req(undefined, "R1"), o);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(429);
  });
  it("enforces the per-tester daily spend cap", async () => {
    process.env.SPEND_UNITS_PER_TESTER_DAILY = "25";
    const o = { ...opts, key: "sp", maxPerMin: 100 };
    expect((await guard(await req(undefined, "S1"), o)).ok).toBe(true); // 10
    expect((await guard(await req(undefined, "S1"), o)).ok).toBe(true); // 20
    const r = await guard(await req(undefined, "S1"), o); // 30 > 25
    expect(r.ok).toBe(false);
    if (!r.ok) expect((await r.response.json()).code).toBe("budget_tester");
  });
  it("rejects oversize bodies before auth work", async () => {
    const big = new Request("http://x/api", { method: "POST", headers: { "content-length": "99999" } });
    const r = await guard(big, { ...opts, key: "sz" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(413);
  });
});
