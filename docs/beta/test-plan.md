# De-risk test plan

**Priority (Rajeev, Dec 21): 1) triage model quality — `triage-model-comparison.md`; 2) alerts that do not hinge on Meta — `alert-options.md`; then STT, translation, Android.**

| # | Part | Command | Pass bar (proposed — adjust) |
|---|------|---------|------------------------------|
| 1 | AI triage | `BASE=… CODE=… npm run eval:triage` (50 cases; raise `SPEND_UNITS_PER_TESTER_DAILY` ≥ 600; leave Twilio unset) | 0 dangerous under-triage; ≥ 90% within expected ESI; 0 triage-tool failures; no clarifying question on arrest/not-breathing; median time-to-triage reported |
| 2 | Sarvam STT | `npm run eval:roundtrip` | each language ≥ 0.8 mean transcript similarity (synthetic audio — still need 10 real phone clips per language) |
| 3 | Translation + voice | `npm run eval:translate` → open `eval/out/translation-review.html` | Rajeev judges 10 per language; no "wrong meaning" on any safety instruction |
| 4 | WhatsApp sandbox | `npm test` (mocked) then, after your phone joins, `web/scripts/whatsapp-sandbox-send.mjs` | 1 message delivered, then 4 role messages from a preview dispatch |
| 5 | Android | `docs/beta/android-install.md` | signed APK installs on 2 phones; screen-lock test passes |

Triage cases were drafted by a Haiku subagent; the Hindi/Kannada/Tamil/Telugu text is **not native-reviewed** (`nativeReviewNeeded`). The agent receives the English translation, as in the real pipeline.
