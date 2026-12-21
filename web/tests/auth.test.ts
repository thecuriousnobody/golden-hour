import { beforeEach, describe, expect, it } from "vitest";
import { issueToken, lookupInviteCode, verifyToken } from "@/lib/server/auth";

beforeEach(() => {
  process.env.APP_TOKEN_SECRET = "unit-test-secret";
  process.env.BETA_INVITE_CODES = "abc123:T01, def456:T02";
});

describe("signed app tokens", () => {
  it("round-trips a valid token", async () => {
    const t = await issueToken("T01");
    expect((await verifyToken(t))?.t).toBe("T01");
  });
  it("rejects tampering, truncation and wrong secret", async () => {
    const t = await issueToken("T01");
    expect(await verifyToken(t + "x")).toBeNull();
    expect(await verifyToken(t.slice(0, -4))).toBeNull();
    const [body] = t.split(".");
    expect(await verifyToken(`${body}.AAAA`)).toBeNull();
    process.env.APP_TOKEN_SECRET = "other";
    expect(await verifyToken(t)).toBeNull();
  });
  it("rejects expired tokens", async () => {
    expect(await verifyToken(await issueToken("T01", -10))).toBeNull();
  });
  it("looks up invite codes exactly", () => {
    expect(lookupInviteCode("abc123")).toBe("T01");
    expect(lookupInviteCode(" def456 ")).toBe("T02");
    expect(lookupInviteCode("abc12")).toBeNull();
    expect(lookupInviteCode("")).toBeNull();
  });
});
