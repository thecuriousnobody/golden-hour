// Live smoke test of a deployed/dev backend:  BASE=https://... CODE=invite node scripts/smoke.mjs
// Checks auth wall, sign-in, and that the dispatcher triages a chest-pain case.
const BASE = process.env.BASE ?? "http://localhost:4005";
const CODE = process.env.CODE;
let fail = 0;
const ok = (c, m) => { console.log(`${c ? "PASS" : "FAIL"}  ${m}`); if (!c) fail++; };

const noAuth = await fetch(`${BASE}/api/dispatch`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
ok(noAuth.status === 401 || noAuth.status === 503, `unauthenticated dispatch blocked (${noAuth.status})`);

if (!CODE) { console.log("Set CODE=<invite code> to run the authed checks."); process.exit(fail ? 1 : 0); }

const s = await fetch(`${BASE}/api/session`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: CODE }) });
const { token } = await s.json();
ok(Boolean(token), "invite code exchanged for token");

const cases = [
  { name: "chest pain", text: "My grandfather has chest pain and is sweating a lot, left arm numb", expectTools: ["triagePatient"] },
];
for (const c of cases) {
  const r = await fetch(`${BASE}/api/dispatch`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({
      messages: [{ id: "1", role: "user", parts: [{ type: "text", text: c.text }] }],
      caller: { lat: 12.9716, lng: 77.5946, language: "en", name: "Smoke", phone: "+919000000000", familyContacts: [] },
    }),
  });
  const body = await r.text();
  ok(r.status === 200, `${c.name}: HTTP ${r.status}`);
  for (const t of c.expectTools) ok(body.includes(t), `${c.name}: agent called ${t}`);
}
process.exit(fail ? 1 : 0);
