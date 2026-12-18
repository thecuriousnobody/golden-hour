# Golden Hour — Charter

> **DRAFT for Rajeev's review.** Written from `CLAUDE.md`, `README.md`, `docs/grill/*` and `docs/beta/*`.
> Anything marked **[INFERRED]** is my reading, not something already written down — please correct or strike it.
> Nothing here is a legal or medical sign-off.

## 1. Mission
Voice-first AI emergency coordination for India, so more people reach the right care inside the golden hour. Only ~7% of trauma patients in India reach hospital within the first hour (vs ~50% in the USA); the project aims to compress the response timeline from hours to seconds by coordinating hospital, ambulance, responders and family in parallel. *(Source: CLAUDE.md.)*

## 2. Who it serves
- **Primary:** frightened bystanders and family members making an emergency call, often in Kannada, Hindi, Tamil, Telugu or Hinglish, often on a mid-range Android phone. *(CLAUDE.md.)*
- **Receivers:** hospital ERs, ambulance dispatch, on-call nurses/responders, and the caller's emergency contacts.
- **Beta testers [INFERRED]:** invited adults in Bengaluru who test under supervision and know it is not a live service.

## 3. Jan 15 2027 supervised Bangalore beta — scope **[INFERRED from the beta work; confirm]**
**In scope**
- Invite-only testers (personal invite code), Android app + web, Bengaluru region defaults (+91, 108/112).
- Voice/typed intake in English + Kannada/Hindi/Tamil/Telugu; AI triage (ESI-aligned) → capability-matched hospital suggestion → WhatsApp fan-out (sandbox now; Meta-approved templates when verification lands).
- Offline failsafe card (call 108/112, first aid, hospital phone list).
- Session logging for tester review, error monitoring, spend caps.

**Out of scope for the beta**
- Replacing or acting as 108/112; any claim of being a live emergency service.
- Public release, Play Store listing, unsupervised use.
- Diagnosis, treatment decisions, medication advice beyond standard first-aid guidance.
- Live bed/ICU availability, speaker diarization, self-hosted medical LLM, background/lock-screen foreground service *(known gaps, post-beta)*.
- Alerting real hospitals/ambulances/nurses who have not agreed (see §4).

**Go/no-go:** Dec 28 2026 on the build **[INFERRED from the request]**.

## 4. Safety rules (non-negotiable)
1. **Never a medical diagnosis.** Golden Hour is clinical *decision support*, not diagnostic software. The line *"AI-assisted triage — not a medical diagnosis. Final decisions made by medical professionals."* is pinned in the UI and stated by the agent. *(CLAUDE.md, CDSCO CDS-vs-SaMD reasoning.)*
2. **Human oversight.** Humans make final decisions; the app always keeps a one-tap call to 108/112 visible and works as an offline card when the AI fails. Beta sessions are supervised.
3. **Consent.** Testers consent (versioned, re-asked when wording changes) to processing and logging, and confirm their emergency contact agreed to receive test messages.
4. **No alerts to hospitals, ambulances or responders without their consent.** During the beta, those roles are routed to supervisor/tester phones (`DEMO_WHATSAPP_*`) unless the recipient has agreed in writing. Hospital data must be phone-verified first (`docs/beta/hospital-verification.md`). **[INFERRED — please confirm this is the rule you want.]**
5. **Fail safe, not silent.** Unknown GPS shows a labelled fallback; unknown hospital capability defaults to basic ICU only; a failed agent shows the failsafe card.
6. **Bias to action, honest about limits.** Few clarifying questions; assumptions stated aloud; never claim a dispatch happened that did not.

## 5. Data handling
- **On device:** name, phone, emergency contact, consent record, access token (WebView local storage). *(Beta work.)*
- **Sent to the backend per request:** the conversation, approximate location, caller name/phone/contacts needed to dispatch.
- **Third parties:** Anthropic (agent/triage), Sarvam (speech, translation, TTS), Google Places (hospital lookup), Twilio/WhatsApp (alerts), Vercel (hosting). **[INFERRED list from the code.]**
- **Logged for tester review:** each turn's user text, agent reply, tools used, token counts, coarse location (2 decimals), errors; phone numbers masked; 60-day retention when Upstash is configured. Covered by the consent text. **[INFERRED — retention period is my default; the original Android v0 brief said nothing would be persisted server-side, so this is a deliberate change that needs your OK.]**
- Testers can ask for deletion. No real patient data is used in the beta. **[INFERRED]**
- Keys and tokens live only in Vercel env vars; never in the repo or chat.

## 6. Model & tooling policy
- **In the app:** Claude Haiku 4.5 for dispatcher + triage today. Longer-term path (Gemini Flash free tier, then self-hosted OpenBioLLM-70B) is a roadmap item in `CLAUDE.md`, not a beta commitment.
- **Building the app:** Claude Sonnet 5.5 for coding, with lean subagents to conserve tokens. **[INFERRED from the request.]**
- No model/provider swap in the beta without re-running the smoke and triage checks.

## 7. How decisions get approved **[INFERRED — please correct]**
- **Rajeev decides:** merging to `main`, production deploys, anything that spends money or creates accounts (Meta/Twilio verification, Upstash, provider budgets), contacting people outside the team (hospitals, testers, vendors), consent/legal wording, and the Dec 28 go/no-go.
- **Claude may do without asking:** code, tests, docs and PRs on a feature branch; never merges or deploys.
- Work lands via PR; CI-style checks are `npm run typecheck`, `npm test`, both `next build` variants, and `npm run eval:smoke` against a preview.
- Anything affecting §4 needs an explicit yes recorded in the PR.

## 8. Open questions for Rajeev
1. Is §4.4 the rule you want (no outside-party alerts without agreement), and who gives that agreement for each hospital?
2. Is 60-day session logging acceptable, or should the beta persist nothing server-side as in the v0 brief?
3. Who owns consent wording and any DPDP Act (India) review before testers sign up?
4. Is the beta English + Kannada only in practice, or all four languages?
