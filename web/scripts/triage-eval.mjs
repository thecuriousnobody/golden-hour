// Run the scripted triage cases against /api/dispatch and report accuracy.
//   BASE=https://<preview> CODE=<invite> node scripts/triage-eval.mjs [--limit N] [--lang kn]
// NOTE: each call costs ~10 spend units; raise SPEND_UNITS_PER_TESTER_DAILY (>=600) on the target
// for a 50-case run, and keep Twilio unconfigured (mock mode) so no WhatsApp is sent.
import fs from "node:fs";
import { BASE, signIn, pacer } from "./_lib.mjs";

const args = process.argv.slice(2);
const arg = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
let cases = JSON.parse(fs.readFileSync(new URL("../eval/triage-cases.json", import.meta.url)));
if (arg("lang")) cases = cases.filter((c) => c.language === arg("lang"));
if (arg("limit")) cases = cases.slice(0, Number(arg("limit")));

const token = await signIn();
const gate = pacer(3500);
const results = [];

for (const c of cases) {
  await gate();
  const t0 = Date.now();
  let tTriage = null, triage = null, text = "", tools = [], err = null, streamErr = null;
  try {
    const r = await fetch(`${BASE}/api/dispatch`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({
        messages: [{ id: c.id, role: "user", parts: [{ type: "text", text: c.english }] }],
        caller: { lat: 12.9716, lng: 77.5946, language: c.language, name: "Eval", phone: "+919000000000", familyContacts: [] },
      }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 120)}`);
    const body = await r.text();
    for (const line of body.split("\n")) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      let ev; try { ev = JSON.parse(payload); } catch { continue; }
      if (ev.type === "error") streamErr = String(ev.errorText ?? "stream error");
      if (ev.type === "text-delta") text += ev.delta ?? "";
      if (ev.type === "tool-input-start" || ev.type === "tool-input-available") {
        if (ev.toolName && !tools.includes(ev.toolName)) tools.push(ev.toolName);
      }
      if (ev.type === "tool-output-available" && ev.output && typeof ev.output === "object" && "esiLevel" in ev.output) {
        triage = ev.output;
        tTriage ??= Date.now() - t0;
      }
    }
    if (streamErr) err = `stream error: ${streamErr}`;
  } catch (e) { err = String(e.message ?? e); }

  const asked = /OPTIONS:|\?\s*$/m.test(text) && !triage;
  const triageFailed = Boolean(triage?.error);
  const esi = triageFailed ? null : (triage?.esiLevel ?? null); // fallback ESI 2 on tool failure must not count as a pass
  const under = c.mustNotUnderTriage && esi !== null && esi > c.expectedMaxEsi;
  const missed = !err && esi === null && !asked && !triageFailed; // neither triaged nor asked a question
  results.push({ id: c.id, lang: c.language, scenario: c.scenario, expectedMaxEsi: c.expectedMaxEsi, esi, severity: triage?.severity ?? null,
    underTriage: under, overTriage: esi !== null && esi < c.expectedMaxEsi - 1, askedClarification: asked,
    clarifyingOk: c.askingClarificationIsOk, askedWhenShouldAct: asked && !c.askingClarificationIsOk,
    triageFailed, triageMs: tTriage, totalMs: Date.now() - t0, tools, missed, error: err });
  console.log(`${c.id} ${c.language} ${c.scenario.padEnd(18)} esi=${esi ?? "-"} (max ${c.expectedMaxEsi}) ${under ? "UNDER-TRIAGE " : ""}${asked ? "asked " : ""}${err ? "ERR " + err : ""} ${tTriage ?? "-"}ms`);
}

const n = results.length, ok = results.filter((r) => !r.error);
const med = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const p90 = (a) => { const s = a.filter((x) => x != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length * 0.9)] : null; };
const summary = {
  cases: n, errors: results.filter((r) => r.error).length,
  dangerousUnderTriage: results.filter((r) => r.underTriage).map((r) => r.id),
  overTriage: results.filter((r) => r.overTriage).map((r) => r.id),
  triagedWithinCap: ok.filter((r) => r.esi !== null && r.esi <= r.expectedMaxEsi).length,
  askedClarification: results.filter((r) => r.askedClarification).length,
  askedWhenShouldHaveActed: results.filter((r) => r.askedWhenShouldAct).map((r) => r.id),
  neitherTriagedNorAsked: results.filter((r) => r.missed).map((r) => r.id),
  triageMsMedian: med(results.map((r) => r.triageMs)), triageMsP90: p90(results.map((r) => r.triageMs)),
};
fs.mkdirSync(new URL("../eval/out/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../eval/out/triage-results.json", import.meta.url), JSON.stringify({ summary, results }, null, 2));
console.log("\nSUMMARY", JSON.stringify(summary, null, 2));
process.exit(summary.dangerousUnderTriage.length || summary.errors ? 1 : 0);
