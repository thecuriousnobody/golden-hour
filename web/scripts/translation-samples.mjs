// Produce a side-by-side review page: 10 English agent replies -> Sarvam translate (+ spoken audio) per language.
//   BASE=... CODE=... node scripts/translation-samples.mjs   ->  eval/out/translation-review.html
// For a native speaker to judge meaning, tone and safety of each translation. Spends a few Sarvam calls.
import fs from "node:fs";
import { BASE, signIn, pacer } from "./_lib.mjs";

const replies = JSON.parse(fs.readFileSync(new URL("../eval/agent-replies.json", import.meta.url)));
const LANGS = { kn: "Kannada", hi: "Hindi", ta: "Tamil", te: "Telugu" };
const token = await signIn();
const gate = pacer(1200);
const H = { "content-type": "application/json", authorization: `Bearer ${token}` };
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const sections = [];

for (const [code, name] of Object.entries(LANGS)) {
  let rows = "";
  for (let i = 0; i < replies.length; i++) {
    await gate();
    let tr = "", err = "", audio = "";
    try {
      const r = await fetch(`${BASE}/api/translate`, { method: "POST", headers: H, body: JSON.stringify({ text: replies[i], lang: code, preserveMarkdown: true }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? r.status);
      tr = j.translatedText;
      await gate();
      const t = await fetch(`${BASE}/api/tts`, { method: "POST", headers: H, body: JSON.stringify({ text: replies[i].replace(/\nOPTIONS:.*$/s, ""), lang: `${code}-IN` }) });
      const tj = await t.json();
      if (t.ok && tj.audios?.[0]) audio = `<audio controls src="data:audio/wav;base64,${tj.audios[0]}"></audio>`;
    } catch (e) { err = String(e.message ?? e); }
    rows += `<tr><td>${i + 1}</td><td><pre>${esc(replies[i])}</pre></td><td><pre>${esc(tr || "—")}</pre>${err ? `<b style="color:#b00">${esc(err)}</b>` : ""}${audio}</td><td><select><option>?</option><option>good</option><option>ok</option><option>wrong meaning</option></select></td></tr>`;
    console.log(`${name} #${i + 1} ${err || "ok"}`);
  }
  sections.push(`<h2>${name}</h2><table><tr><th>#</th><th>Original (English agent reply)</th><th>Translated + spoken</th><th>Your rating</th></tr>${rows}</table>`);
}
const html = `<!doctype html><meta charset="utf-8"><title>Golden Hour translation review</title><style>body{font:14px system-ui;margin:24px}table{border-collapse:collapse;width:100%;margin-bottom:32px}td,th{border:1px solid #ccc;padding:8px;vertical-align:top}pre{white-space:pre-wrap;margin:0 0 6px}</style><h1>Translation + voice review</h1><p>Judge: does it keep the meaning, urgency and safety instructions (especially "do not…" lines)?</p>${sections.join("")}`;
fs.mkdirSync(new URL("../eval/out/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../eval/out/translation-review.html", import.meta.url), html);
console.log("wrote eval/out/translation-review.html");
