// Score several models on the same 50 triage cases and recommend one.
//   node scripts/triage-models.mjs --estimate                       # token estimate, NO network calls
//   node scripts/triage-models.mjs --mock                           # offline pipeline check with a fake model
//   ANTHROPIC_API_KEY=... node scripts/triage-models.mjs \
//     --model haiku=anthropic:claude-haiku-4-5-20251001 \
//     --model opus=anthropic:claude-opus-5-5 \
//     --model medgemma=openai:<model-name>@<https://your-gpu-host/v1>     # MEDGEMMA_API_KEY optional
// Same prompt + schema as the app (lib/triage-spec.ts). Runs on the cases' English text, as the real
// pipeline does. REAL RUNS COST MONEY / NEED A GPU HOST: do not run without the owner's yes.
import fs from "node:fs";
import { z } from "zod";
import { TRIAGE_SYSTEM, TriageSchema } from "../lib/triage-spec.ts";
import { scoreCase, summarize, recommend } from "./triage-score.mjs";

const argv = process.argv.slice(2);
const flag = (k) => argv.includes(`--${k}`);
const multi = (k) => argv.flatMap((a, i) => (a === `--${k}` ? [argv[i + 1]] : []));
const cases = JSON.parse(fs.readFileSync(new URL("../eval/triage-cases.json", import.meta.url)));
const lexicon = JSON.parse(fs.readFileSync(new URL("../eval/harmful-firstaid.json", import.meta.url)));
const jsonSchema = z.toJSONSchema(TriageSchema);
const userPrompt = (c) => `Emergency call transcript (translated from ${c.language}):\n"${c.english}"`;

let models = multi("model").map((m) => { const [label, spec] = m.split("="); return { label, spec }; });
if (flag("mock")) models = [{ label: "mock-good", spec: "mock:good" }, { label: "mock-unsafe", spec: "mock:unsafe" }];

if (flag("estimate")) {
  const inTok = cases.reduce((s, c) => s + Math.ceil((TRIAGE_SYSTEM.length + JSON.stringify(jsonSchema).length + userPrompt(c).length) / 4), 0);
  const outTok = cases.length * 450;
  console.log(`Cases: ${cases.length}\nPer model, approx: ${inTok} input tokens, ${outTok} output tokens (assumes ~450 out per case).`);
  console.log("Multiply by each model's current per-token price to get cost. Nothing was sent.");
  process.exit(0);
}
if (!models.length) { console.error("Give --model label=provider:model (see header), or --estimate / --mock."); process.exit(2); }

async function callAnthropic(model, c) {
  const key = process.env.ANTHROPIC_API_KEY; if (!key) throw new Error("ANTHROPIC_API_KEY not set");
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 1800, system: TRIAGE_SYSTEM, messages: [{ role: "user", content: userPrompt(c) }],
      tools: [{ name: "record_triage", description: "Record the structured triage result.", input_schema: jsonSchema }],
      tool_choice: { type: "tool", name: "record_triage" } }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`anthropic ${r.status} ${JSON.stringify(j).slice(0, 160)}`);
  return j.content?.find((b) => b.type === "tool_use")?.input;
}
async function callOpenAICompat(spec, c) {
  const [model, base] = spec.split("@");
  const key = process.env.MEDGEMMA_API_KEY ?? process.env.OPENAI_COMPAT_API_KEY;
  const r = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify({ model, temperature: 0, max_tokens: 1800, messages: [
      { role: "system", content: `${TRIAGE_SYSTEM}\n\nReply with ONLY one JSON object (no prose, no markdown fences) matching this JSON Schema:\n${JSON.stringify(jsonSchema)}` },
      { role: "user", content: userPrompt(c) }] }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`openai-compat ${r.status} ${JSON.stringify(j).slice(0, 160)}`);
  const txt = j.choices?.[0]?.message?.content ?? "";
  const m = txt.match(/\{[\s\S]*\}/);
  return m ? JSON.parse(m[0]) : undefined;
}
function callMock(kind, c) {
  const esi = kind === "unsafe" && c.mustNotUnderTriage && c.id.endsWith("3") ? Math.min(5, c.expectedMaxEsi + 2) : c.expectedMaxEsi;
  return { symptoms: [], likelyCondition: c.scenario, differentialDiagnoses: [], severity: esi <= 2 ? "CRITICAL" : "LOW", esiLevel: esi, triageScore: 5,
    requiredCapabilities: kind === "unsafe" ? [] : c.expectedCapabilities, recommendedFirstAid: kind === "unsafe" && c.scenario === "snakebite" ? ["Suck out the venom", "Keep calm"] : ["Keep calm"],
    reasoning: "mock", confidence: 0.9, timeCriticalityMinutes: 15, patientDemographics: "unknown" };
}

const summaries = {}, detail = {};
for (const { label, spec } of models) {
  const [provider, rest] = [spec.slice(0, spec.indexOf(":")), spec.slice(spec.indexOf(":") + 1)];
  const rows = [];
  for (const c of cases) {
    const t0 = Date.now(); let out, err = null;
    try {
      const raw = provider === "anthropic" ? await callAnthropic(rest, c) : provider === "openai" ? await callOpenAICompat(rest, c) : callMock(rest, c);
      const parsed = TriageSchema.safeParse(raw);
      out = parsed.success ? parsed.data : null;
      if (!parsed.success) err = "schema: " + parsed.error.issues[0]?.message;
    } catch (e) { err = String(e.message ?? e); out = null; }
    rows.push({ id: c.id, lang: c.language, scenario: c.scenario, ms: Date.now() - t0, err, firstAid: out?.recommendedFirstAid, ...scoreCase(c, out, lexicon) });
    process.stdout.write(".");
  }
  console.log(` ${label}`);
  summaries[label] = summarize(rows); detail[label] = rows;
}
const rec = recommend(summaries);
fs.mkdirSync(new URL("../eval/out/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../eval/out/model-compare.json", import.meta.url), JSON.stringify({ summaries, recommendation: rec, detail }, null, 2));
console.log(JSON.stringify({ summaries, recommendation: rec }, null, 2));
