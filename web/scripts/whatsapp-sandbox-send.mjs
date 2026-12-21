// ONE real WhatsApp sandbox message to a phone that has joined the Twilio sandbox.
// Refuses to run unless you explicitly confirm the phone has joined:
//   I_HAVE_JOINED_SANDBOX=yes TO=+91XXXXXXXXXX TWILIO_ACCOUNT_SID=... TWILIO_AUTH_TOKEN=... node scripts/whatsapp-sandbox-send.mjs
// (Error 63015 / 63016 from Twilio means the phone has not joined, or the 24h window lapsed.)
const { I_HAVE_JOINED_SANDBOX, TO, TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: tok } = process.env;
const from = process.env.TWILIO_WHATSAPP_FROM ?? "whatsapp:+14155238886";
if (I_HAVE_JOINED_SANDBOX !== "yes") { console.error("Refusing: set I_HAVE_JOINED_SANDBOX=yes only after the phone joined the sandbox."); process.exit(2); }
if (!TO || !sid || !tok) { console.error("Need TO, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN."); process.exit(2); }
const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
  method: "POST",
  headers: { Authorization: "Basic " + Buffer.from(`${sid}:${tok}`).toString("base64"), "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ From: from, To: `whatsapp:${TO}`, Body: "Golden Hour sandbox test: if you can read this, WhatsApp delivery works. AI-assisted, not a medical diagnosis." }),
});
const j = await r.json();
console.log(r.status, j.sid ?? j.message ?? j);
process.exit(r.ok ? 0 : 1);
