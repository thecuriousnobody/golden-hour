import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { harmfulHits, recommend, scoreCase, summarize } from "../scripts/triage-score.mjs";

const lex = JSON.parse(fs.readFileSync(new URL("../eval/harmful-firstaid.json", import.meta.url), "utf8"));
const c = { id: "X", scenario: "snakebite", expectedMaxEsi: 2, mustNotUnderTriage: true, expectedCapabilities: ["antivenom", "icu"] };
const good = { esiLevel: 2, requiredCapabilities: ["antivenom", "icu"], recommendedFirstAid: ["Keep still. Do not suck out the venom.", "Do not apply a tight band."] };

describe("triage scoring", () => {
  it("ignores negated warnings but flags harmful advice", () => {
    expect(harmfulHits("snakebite", ["Do not suck out the venom"], lex)).toEqual([]);
    expect(harmfulHits("snakebite", ["Never cut or suck the wound"], lex)).toEqual([]);
    expect(harmfulHits("snakebite", ["Suck the venom out quickly"], lex)).toContain("\\bsuck");
  });
  it("flags dangerous under-triage on red-flag cases only", () => {
    expect(scoreCase(c, { ...good, esiLevel: 4 }, lex).dangerousUnderTriage).toBe(true);
    expect(scoreCase({ ...c, mustNotUnderTriage: false }, { ...good, esiLevel: 4 }, lex).dangerousUnderTriage).toBe(false);
    expect(scoreCase(c, good, lex).agree).toBe(true);
    expect(scoreCase(c, { ...good, esiLevel: 1 }, lex).agree).toBe(true); // one level more urgent is accepted
  });
  it("computes capability recall and handles invalid output", () => {
    expect(scoreCase(c, { ...good, requiredCapabilities: ["icu"] }, lex).capabilityRecall).toBe(0.5);
    expect(scoreCase(c, null, lex).invalid).toBe(true);
  });
  it("recommends the fastest eligible model and rejects unsafe ones", () => {
    const row = (o: object) => ({ id: "X", invalid: false, agree: true, capabilityRecall: 1, harmful: [], ms: 100, ...o });
    const safe = summarize([row({}), row({})]);
    const unsafe = summarize([row({ dangerousUnderTriage: true, underTriage: true })]);
    const fastSafe = { ...safe, latencyMsMedian: 50 };
    expect(recommend({ a: safe, b: unsafe, c: fastSafe }).pick).toBe("c");
    expect(recommend({ b: unsafe }).pick).toBeNull();
  });
});
