# WhatsApp templates for Meta approval (production sender)

**Status:** DRAFTS. Nothing has been submitted. Submission happens in Twilio Content Template Builder / Meta Business Manager by Rajeev (or with his yes). Sandbox remains the Jan 15 fallback.

Category for all four: **UTILITY** (transactional alert about a user-initiated action). Do not use MARKETING. Language: English first (`en`); add `hi` and `kn` versions as separate templates once English is approved.

Variable contract (must match `web/lib/tools/whatsapp-payload.ts`):
`{{1}}` recipient name · `{{2}}` situation summary · `{{3}}` severity · `{{4}}` location + maps link · `{{5}}` caller name · `{{6}}` caller phone.
Meta rule of thumb: variables can't carry line breaks/tabs, and the template needs real words around them (not a bare variable). Provide sample values at submission.

## 1. `gh_hospital_alert` (hospital ER)
> Golden Hour test alert for {{1}}: a patient may be on the way. Situation: {{2}}. Severity: {{3}}. Location: {{4}}. Caller: {{5}}, {{6}}. This is an AI-assisted triage message, not a medical diagnosis. Please confirm by calling the caller.

## 2. `gh_ambulance_alert` (ambulance dispatch)
> Golden Hour test alert for {{1}}: possible emergency pickup needed. Situation: {{2}}. Severity: {{3}}. Location: {{4}}. Caller: {{5}}, {{6}}. AI-assisted triage, not a medical diagnosis. Please call the caller to confirm.

## 3. `gh_nurse_alert` (on-call nurse / responder)
> Golden Hour test alert for {{1}}: a nearby person may need first-aid help. Situation: {{2}}. Severity: {{3}}. Location: {{4}}. Caller: {{5}}, {{6}}. AI-assisted triage, not a medical diagnosis. Reply or call only if you can safely assist.

## 4. `gh_family_alert` (emergency contact)
> Hello {{1}}, Golden Hour is notifying you because {{5}} reported an emergency. Situation: {{2}}. Severity: {{3}}. Location: {{4}}. You can reach {{5}} at {{6}}. This is an automated AI-assisted message, not a medical diagnosis. If life is at risk, call 108 or 112.

### Sample values for submission
{{1}} Priya · {{2}} Elderly man with chest pain and sweating · {{3}} CRITICAL · {{4}} MG Road, Bengaluru https://maps.google.com/?q=12.97,77.59 · {{5}} Asha · {{6}} +919800000000

## Switching from sandbox to production (when verification lands)
1. In Twilio: finish business verification, register the WhatsApp sender, create a Messaging Service, create the 4 templates above and submit for approval.
2. On Vercel set: `TWILIO_WHATSAPP_MODE=production`, `TWILIO_MESSAGING_SERVICE_SID`, `TWILIO_CONTENT_SID_HOSPITAL|AMBULANCE|NURSE|FAMILY` (the `HX…` SIDs). Redeploy.
3. Verify with `DEMO_WHATSAPP_OVERRIDE_TO` set to a supervisor phone, then unset it for real recipients.
4. If a role has no approved SID, the code logs a warning and tries free-form, which only delivers inside the 24-hour customer-service window — treat that as a misconfiguration.

Until then: `TWILIO_WHATSAPP_MODE=sandbox` (default) — testers must join the sandbox; use the `DEMO_WHATSAPP_*` overrides.
