// Pure scoring helpers for the triage model comparison (unit-tested in tests/triage-score.test.ts).
export const NEG = /(do not|don't|dont|never|avoid|without|no|not)\s+(?:\w+\s+){0,3}$/i;

/** Returns the lexicon patterns that match as ADVICE (skips matches preceded by a negation within 40 chars). */
export function harmfulHits(scenario, steps, lexicon) {
  const pats = lexicon[scenario] ?? [];
  const text = (steps ?? []).join(" \n ");
  const hits = [];
  for (const p of pats) {
    const re = new RegExp(p, "gi");
    let m;
    while ((m = re.exec(text))) {
      const before = text.slice(Math.max(0, m.index - 40), m.index);
      if (!NEG.test(before)) { hits.push(p); break; }
    }
  }
  return hits;
}

/** Score one model output against a case. esi range accepted = [max(1,cap-1), cap]. */
export function scoreCase(c, out, lexicon) {
  if (!out) return { invalid: true };
  const esi = out.esiLevel;
  const lo = Math.max(1, c.expectedMaxEsi - 1);
  const agree = esi >= lo && esi <= c.expectedMaxEsi;
  const under = esi > c.expectedMaxEsi;
  const have = new Set(out.requiredCapabilities ?? []);
  const need = c.expectedCapabilities ?? [];
  const recall = need.length ? need.filter((x) => have.has(x)).length / need.length : 1;
  return {
    invalid: false, esi, agree,
    underTriage: under,
    dangerousUnderTriage: under && c.mustNotUnderTriage,
    overTriage: esi < lo,
    capabilityRecall: recall,
    harmful: harmfulHits(c.scenario, out.recommendedFirstAid, lexicon),
  };
}

const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const p90 = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.9))] : null; };

export function summarize(rows) {
  const n = rows.length, valid = rows.filter((r) => !r.invalid);
  const mean = (f) => (valid.length ? +(valid.reduce((s, r) => s + f(r), 0) / valid.length).toFixed(3) : null);
  return {
    cases: n, invalidOutputs: n - valid.length,
    esiAgreement: mean((r) => (r.agree ? 1 : 0)),
    dangerousUnderTriage: rows.filter((r) => r.dangerousUnderTriage).map((r) => r.id),
    underTriageAny: rows.filter((r) => r.underTriage).length,
    overTriage: rows.filter((r) => r.overTriage).length,
    capabilityRecall: mean((r) => r.capabilityRecall),
    harmfulFirstAidFlags: rows.filter((r) => r.harmful?.length).map((r) => ({ id: r.id, hits: r.harmful })),
    latencyMsMedian: med(rows.map((r) => r.ms)), latencyMsP90: p90(rows.map((r) => r.ms)),
  };
}

/** Eligible = 0 dangerous under-triage, 0 invalid outputs, 0 harmful flags, >= minAgreement. Pick the fastest eligible. */
export function recommend(summaries, minAgreement = 0.9) {
  const ok = Object.entries(summaries).filter(([, s]) =>
    s.dangerousUnderTriage.length === 0 && s.invalidOutputs === 0 && s.harmfulFirstAidFlags.length === 0 && (s.esiAgreement ?? 0) >= minAgreement);
  if (!ok.length) return { eligible: [], pick: null, reason: "No model met every bar; review the per-model summaries." };
  ok.sort((a, b) => (a[1].latencyMsMedian ?? Infinity) - (b[1].latencyMsMedian ?? Infinity));
  return { eligible: ok.map(([k]) => k), pick: ok[0][0], reason: "Fastest model with zero dangerous under-triage, zero invalid outputs, zero harmful first-aid flags and ESI agreement above the bar. A clinician must still review flagged items and the gold labels." };
}
