# WhatsApp sandbox path (Jan 15 fallback)

**Verified in code only** (`tests/send-whatsapp-sandbox.test.ts`, mocked network): request URL/auth/form fields, mock mode without credentials, demo-override routing + prefix, honest failure reporting. **Nothing has been sent to any phone.**

## To go live in sandbox mode (Rajeev)
1. Twilio Console → Messaging → Try it out → Send a WhatsApp message: note the sandbox number and your two-word join code.
2. From each test phone, WhatsApp the join code to the sandbox number. Joins last 72 h of inactivity; testers re-send the code if messages stop.
3. Vercel env: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM=whatsapp:+14155238886`, `TWILIO_WHATSAPP_MODE=sandbox`, and `DEMO_WHATSAPP_OVERRIDE_TO=<your phone>` so every role lands on a phone that joined.
4. Tell me when your phone has joined; then run `I_HAVE_JOINED_SANDBOX=yes TO=+91… node web/scripts/whatsapp-sandbox-send.mjs` once (or I do, with your yes).
5. Then one full app dispatch from the preview should show 4 prefixed messages on your phone.
