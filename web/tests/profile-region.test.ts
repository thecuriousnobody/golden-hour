import { describe, expect, it } from "vitest";
import { normalizePhone } from "@/lib/profile";
import { REGION } from "@/lib/region";
import { emergencyNumberFor } from "@/lib/failsafe-content";
import { maskPhone } from "@/lib/server/session-log";

describe("region defaults", () => {
  it("is Bengaluru / +91 / 108 by default", () => {
    expect(REGION.id).toBe("bangalore");
    expect(REGION.countryCode).toBe("91");
    expect(emergencyNumberFor(REGION.countryCode).display).toBe("108");
    expect(emergencyNumberFor(REGION.countryCode).secondary?.display).toBe("112");
    expect(REGION.lat).toBeCloseTo(12.97, 1);
  });
});

describe("phone handling", () => {
  it("normalises Indian numbers", () => {
    expect(normalizePhone("98123 45678", "91")).toBe("+919812345678");
    expect(normalizePhone("098123 45678", "91")).toBe("+919812345678");
    expect(normalizePhone("+91 98123-45678", "91")).toBe("+919812345678");
    expect(normalizePhone("12345", "91")).toBeNull();
  });
  it("masks numbers in logs", () => {
    expect(maskPhone("call +919812345678 now")).not.toContain("9812345678");
  });
});
