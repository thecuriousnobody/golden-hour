// Round trip per language: native text -> /api/tts (Sarvam bulbul) -> /api/speech (Sarvam saaras) -> compare.
//   BASE=... CODE=... node scripts/sarvam-roundtrip.mjs [--per-lang 10]
// Uses native phrases from eval/triage-cases.json. Needs the target to have SARVAM_API_KEY.
import fs from "node:fs";
import { BASE, signIn, similarity, pacer } from "./_lib.mjs";

const perLang = Number(process.argv[process.argv.indexOf("--per-lang") + 1]) || 10;
const cases = JSON.parse(fs.readFileSync(new URL("../eval/triage-cases.json", import.meta.url)));
const LANGS = { hi: "hi-IN", kn: "kn-IN", ta: "ta-IN", te: "te-IN", en: "en-IN" };
const token = await signIn();
const gate = pacer(2500);
const rows = [];

for (const [lang, code] of Object.entries(LANGS)) {
  for (const c of cases.filter((x) => x.language === lang).slice(0, perLang)) {
    await gate();
    const row = { id: c.id, lang, native: c.native, transcript: null, englishText: null, detected: null, transcriptSim: null, englishSim: null, error: null };
    try {
      const t = await fetch(`${BASE}/api/tts`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ text: c.native, lang: code }) });
      const tj = await t.json();
      if (!t.ok || !tj.audios?.length) throw new Error(`tts ${t.status} ${JSON.stringify(tj).slice(0, 100)}`);
      const wav = Buffer.from(tj.audios[0], "base64");
      const form = new FormData();
      form.append("file", new Blob([wav], { type: "audio/wav" }), "clip.wav");
      const s = await fetch(`${BASE}/api/speech`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: form });
      const sj = await s.json();
      if (!s.ok) throw new Error(`stt ${s.status} ${JSON.stringify(sj).slice(0, 100)}`);
      row.transcript = sj.transcript; row.englishText = sj.englishText; row.detected = sj.detectedLanguage;
      row.transcriptSim = +similarity(c.native, sj.transcript).toFixed(3);
      row.englishSim = +similarity(c.english, sj.englishText).toFixed(3);
    } catch (e) { row.error = String(e.message ?? e); }
    rows.push(row);
    console.log(`${c.id} ${lang} sim=${row.transcriptSim ?? "-"} en=${row.englishSim ?? "-"} det=${row.detected ?? "-"} ${row.error ?? ""}`);
  }
}
const by = {};
for (const r of rows) {
  const b = (by[r.lang] ??= { n: 0, errors: 0, tSum: 0, eSum: 0, detectedOk: 0 });
  b.n++; if (r.error) { b.errors++; continue; }
  b.tSum += r.transcriptSim; b.eSum += r.englishSim;
  if ((r.detected ?? "").toLowerCase().startsWith(r.lang)) b.detectedOk++;
}
const summary = Object.fromEntries(Object.entries(by).map(([l, b]) => [l, { clips: b.n, errors: b.errors, meanTranscriptSimilarity: +(b.tSum / Math.max(1, b.n - b.errors)).toFixed(3), meanEnglishSimilarity: +(b.eSum / Math.max(1, b.n - b.errors)).toFixed(3), languageDetectedCorrectly: b.detectedOk }]));
fs.mkdirSync(new URL("../eval/out/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../eval/out/sarvam-roundtrip.json", import.meta.url), JSON.stringify({ summary, rows }, null, 2));
console.log("\nSUMMARY", JSON.stringify(summary, null, 2));
console.log("\nNote: TTS->STT is a synthetic round trip, NOT a substitute for real phone recordings of real speakers.");
