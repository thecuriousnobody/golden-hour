# Alerts without hinging on Meta verification — options and recommendation

Context: the Twilio account is a trial and the Idea Sandbox Meta portfolio is restricted, so a production WhatsApp sender may not arrive before Jan 15. Assessed against: works with no Meta/Twilio approval, free, reaches real people, honest about what was sent, respects the charter's "no outside party alerted without consent".

| Option | Needs Meta/Twilio? | Cost | Delivery | Caveats |
|---|---|---|---|---|
| **A. Twilio sandbox** (today) | Twilio account; each phone must join | Per-message Twilio fee | Automatic | Only pre-joined phones; joins expire after inactivity; trial accounts also restrict recipients. Fine for 3–5 supervisor phones, not for testers' families. |
| **B. WhatsApp click-to-chat (`wa.me` link)** — built | No | Free | Caller taps Send in their **own** WhatsApp | Not automatic; needs WhatsApp on the caller's phone and the contact on WhatsApp; a panicked caller must tap. Link opening from the Android WebView is **untested**. |
| **C. Native SMS intent (`sms:` link)** — built | No | Caller's own SMS plan | Caller taps Send in their SMS app | Not automatic; works for any phone number, no app needed on the contact's side. App-sent bulk SMS in India has DLT rules, but a message the user sends from their own phone does not. |
| **D. In-app alert card** — built | No | Free | Displayed only | Nobody is contacted; the right default for hospital/ambulance/nurse during the beta (no consent path yet). |
| E. Production WhatsApp sender + templates | Yes (Meta verification) | Per-conversation fees | Automatic | Code is ready (`TWILIO_WHATSAPP_MODE=production`); blocked on verification. Post-beta. |

## Recommendation: `ALERT_MODE=hybrid`
- **Family / emergency contact** → B as primary, C as the fallback button, both on the alert card. Works for every tester with no approvals.
- **Supervisors** (hospital / ambulance / nurse roles routed to team phones via `DEMO_WHATSAPP_*`) → A, the Twilio sandbox, on 3–5 pre-joined phones.
- **If Twilio is not set up at all**: `ALERT_MODE=links` — family via B/C, everything else shown in-app (D). No server-side sending, no spend.
- The agent is told to say honestly when an alert is "ready — tap to send" or "shown only", never "sent".

## Product caveat to decide
Tap-to-send keeps the human in the loop (good for consent, supervised beta) but is slower than an automatic message. If the beta's point is to prove automatic fan-out, A (sandbox) remains the only automatic path until E is available.

## Built (not device-tested)
`web/lib/alert-links.ts`, tool + card changes (amber "ready to send"/"shown only" states, Send on WhatsApp / Send as SMS buttons), 5 new unit tests. To verify on a phone: trigger a dispatch with `ALERT_MODE=hybrid`, tap each button inside the Android app and confirm WhatsApp/SMS open prefilled with the contact and text.
