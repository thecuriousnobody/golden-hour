/**
 * Tester profile + consent, stored on-device only (localStorage in the
 * WebView/browser). Nothing here is sent anywhere until a dispatch happens,
 * at which point name/phone/contacts go to the dispatcher as caller context.
 */

export const CONSENT_VERSION = "2026-12-beta-1";

export interface Contact {
  name: string;
  phone: string;
}

export interface Profile {
  name: string;
  /** E.164, e.g. +919812345678 */
  phone: string;
  contacts: Contact[];
  consentVersion: string;
  consentAt: string;
}

const KEY = "gh.profile";

export function loadProfile(): Profile | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Profile;
    // Re-ask consent whenever the wording version changes.
    if (p.consentVersion !== CONSENT_VERSION) return null;
    if (!p.name || !p.phone || !p.contacts?.length) return null;
    return p;
  } catch {
    return null;
  }
}

export function saveProfile(p: Profile) {
  localStorage.setItem(KEY, JSON.stringify(p));
}

export function clearProfile() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** Normalise to E.164 using the region default for bare 10-digit numbers. */
export function normalizePhone(raw: string, countryCode: string): string | null {
  const cleaned = raw.replace(/[^\d+]/g, "");
  if (cleaned.startsWith("+")) {
    return /^\+\d{8,15}$/.test(cleaned) ? cleaned : null;
  }
  const digits = cleaned.replace(/^0+/, "");
  if (digits.length === 10) return `+${countryCode}${digits}`;
  if (digits.length > 10 && digits.length <= 15) return `+${digits}`;
  return null;
}
