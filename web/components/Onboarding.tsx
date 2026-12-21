"use client";

import { useState } from "react";
import { REGION } from "@/lib/region";
import { getToken, signIn } from "@/lib/auth-client";
import {
  CONSENT_VERSION,
  normalizePhone,
  saveProfile,
  type Profile,
} from "@/lib/profile";

interface Props {
  initial?: Profile | null;
  onDone: (p: Profile) => void;
}

const inputCls =
  "w-full rounded-lg bg-white/5 border border-white/15 px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none focus:border-amber-400/60";

export function Onboarding({ initial, onDone }: Props) {
  const needsCode = !getToken();
  const [code, setCode] = useState("");
  const [name, setName] = useState(initial?.name ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [cName, setCName] = useState(initial?.contacts[0]?.name ?? "");
  const [cPhone, setCPhone] = useState(initial?.contacts[0]?.phone ?? "");
  const [agreed, setAgreed] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const p = normalizePhone(phone, REGION.countryCode);
    const cp = normalizePhone(cPhone, REGION.countryCode);
    if (!name.trim()) return setErr("Please enter your name.");
    if (!p) return setErr("Enter your phone number (10 digits, or with country code).");
    if (!cName.trim() || !cp) return setErr("Add one emergency contact with a valid phone number.");
    if (cp === p) return setErr("Your emergency contact must be a different number from yours.");
    if (!agreed) return setErr("Please tick the box to confirm you understand and agree.");

    setBusy(true);
    if (needsCode) {
      const e = await signIn(code);
      if (e) {
        setBusy(false);
        return setErr(e);
      }
    }
    const profile: Profile = {
      name: name.trim(),
      phone: p,
      contacts: [{ name: cName.trim(), phone: cp }],
      consentVersion: CONSENT_VERSION,
      consentAt: new Date().toISOString(),
    };
    saveProfile(profile);
    setBusy(false);
    onDone(profile);
  }

  return (
    <main className="min-h-screen max-w-md mx-auto px-4 py-8">
      <h1 className="text-xl font-bold" style={{ color: "var(--accent)" }}>
        🚑 Golden Hour — supervised beta
      </h1>
      <p className="mt-2 text-sm text-white/70">
        Thank you for testing. This is an experimental app that is <b>not yet a real emergency
        service</b>. In a real emergency, call <b>108</b> or <b>112</b> first.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4">
        {needsCode && (
          <label className="block text-sm">
            <span className="text-white/70">Tester invite code</span>
            <input className={inputCls} value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="none" autoComplete="off" />
          </label>
        )}
        <label className="block text-sm">
          <span className="text-white/70">Your name</span>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <label className="block text-sm">
          <span className="text-white/70">Your phone number</span>
          <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder={`+${REGION.countryCode} …`} autoComplete="tel" />
        </label>
        <fieldset className="rounded-lg border border-white/10 p-3 space-y-3">
          <legend className="px-1 text-xs text-white/50">Emergency contact (gets test alerts)</legend>
          <input className={inputCls} value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Name (e.g. Mother)" />
          <input className={inputCls} value={cPhone} onChange={(e) => setCPhone(e.target.value)} inputMode="tel" placeholder="Phone" />
          <p className="text-[11px] text-white/40">
            Only enter someone who has agreed to receive test WhatsApp messages from this beta.
          </p>
        </fieldset>

        <div className="rounded-lg bg-white/5 border border-white/10 p-3 text-xs text-white/70 space-y-2">
          <p><b>What you are agreeing to</b></p>
          <ul className="list-disc pl-4 space-y-1">
            <li>This app gives <b>AI-assisted triage — not a medical diagnosis</b>. Final decisions are made by medical professionals. It can be wrong.</li>
            <li>Do not rely on it in a real emergency. Call 108 / 112.</li>
            <li>We process what you say or type, your approximate location, and the details above to run the test, and may send WhatsApp test messages to your emergency contact.</li>
            <li>We keep test-session logs (what was said, what the AI did, errors) so the team can improve the app. You can ask for your data to be deleted.</li>
            <li>Test sessions are supervised by the Golden Hour team.</li>
          </ul>
          <label className="flex items-start gap-2 pt-1 text-white/80">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5" />
            <span>I understand and agree, and my emergency contact has agreed to receive test messages.</span>
          </label>
        </div>

        {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
        <button disabled={busy} className="w-full rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-bold py-3">
          {busy ? "Checking…" : "Continue"}
        </button>
      </form>
    </main>
  );
}
