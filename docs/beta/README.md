# Bangalore supervised beta — engineering runbook

See `/CHARTER.md` (draft) for mission, scope and safety rules.
 (target Jan 15 2027; go/no-go Dec 28)

## What the code now does
| Area | Behaviour |
|---|---|
| Access | Every paid API route needs a signed token (`Authorization: Bearer`). Testers get one by entering a personal invite code (`POST /api/session`). **Fails closed in production** if `APP_TOKEN_SECRET` is unset. |
| Limits | Per-tester per-minute rate limit + daily "spend unit" caps (per tester and global), in `lib/server/guard.ts`. Durable only when Upstash Redis env vars are set; otherwise per-instance memory (NOT a real cap). |
| Dispatcher | 1 retry (was 3), 60 s total / 20 s per step (was 90/25), output capped at 1024 tokens. |
| Monitoring | `reportError()` → structured log line + optional `MONITOR_WEBHOOK_URL` (Slack/Discord-style). |
| Region | `lib/region.ts` is the single source: Bengaluru centre fallback, +91, 108/112, used by server and client. `NEXT_PUBLIC_REGION=peoria` for US demos only. |
| Onboarding | Invite code → own name/phone/emergency contact → consent (versioned, re-asked when wording changes). No hard-coded demo numbers. Pinned "AI-assisted triage — not a medical diagnosis" banner. |
| Logging | Each dispatch turn + client errors → function logs and (with Upstash) `log:<tester>:<day>`, 60-day TTL, phone numbers masked. Read with `POST /api/admin/logs` + `ADMIN_TOKEN`. |
| Tests | `npm test` (vitest: auth, guard, region, phone), `npm run typecheck`, `BASE=… CODE=… npm run eval:smoke` for a live check. |
| WhatsApp | Dual mode via `TWILIO_WHATSAPP_MODE` (`sandbox` default / `production`). Production sends Meta-approved templates (Content API) built from structured fields; drafts in `whatsapp-templates.md`. |
| Capacitor | `web/` pinned to v7 to match the root wrapper (was ^8 in `web/`). |

## Environment variables to set on Vercel (Production + Preview)
`APP_TOKEN_SECRET` (`openssl rand -base64 48`), `BETA_INVITE_CODES` (`code:T01,code:T02,…`),
`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (or Marketplace-injected `KV_REST_API_*`),
`ADMIN_TOKEN`, `MONITOR_WEBHOOK_URL` (optional), `SPEND_UNITS_PER_TESTER_DAILY`, `SPEND_UNITS_GLOBAL_DAILY`,
`DEFAULT_COUNTRY_CODE=91`. Remove any `DEMO_WHATSAPP_*` that points at personal numbers unless intended.

## Needs a human decision / action (not code)
1. **WhatsApp** (Meta verification reportedly started; sandbox is the Jan 15 fallback; template drafts ready, submission needs Rajeev): Twilio sandbox only reaches numbers that joined it. A production sender needs Meta Business verification + approved templates (weeks). Decide: sandbox with pre-joined testers + `DEMO_WHATSAPP_*` routing for the beta, or start Meta verification now.
2. **Provider hard budgets**: set spend limits in the Anthropic, Sarvam and Twilio consoles. The in-app caps are only a software backstop.
3. **Upstash Redis** (free tier is enough) via Vercel Marketplace — makes limits/logs durable.
4. **Hospital data**: someone must phone-verify `data/hospitals/bangalore.json` and the failsafe list (see `hospital-verification.md`). Hospitals/ambulance numbers must not receive test alerts without consent.
5. **Consent wording** (`components/Onboarding.tsx`, `CONSENT_VERSION`) should be reviewed by whoever owns legal/ethics for the beta.
6. **Signed APK + distribution** (keystore, tester install path) — not done here.
7. **Android foreground service** for locked-screen coaching — native work, not done here.

## Known limitations
- Profile + token live in WebView localStorage (not `@capacitor/preferences`); clearing app data signs the tester out.
- Voice default on web is still `en-US` Web Speech; Indian-language STT/TTS via Sarvam unchanged.
- The Peoria seed is still loaded (harmless: distance-filtered).
