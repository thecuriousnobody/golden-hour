/**
 * Single source of truth for everything region-specific, shared by the
 * server (API routes, tools) and the client (UI, geolocation fallback) so the
 * two can never disagree again.
 *
 * Default is Bengaluru for the supervised beta. Set NEXT_PUBLIC_REGION=peoria
 * only for US demos / local testing (NEXT_PUBLIC_ so the static Android export
 * inlines the same value the server sees).
 */

export type RegionId = "bangalore" | "peoria";

export interface Region {
  id: RegionId;
  /** shown when GPS is unavailable and we fall back to the city centre */
  fallbackLabel: string;
  /** city-centre fallback coordinates */
  lat: number;
  lng: number;
  /** E.164 country code digits, no plus */
  countryCode: string;
  /** primary emergency number (ambulance) + unified number */
  emergency: { primary: string; secondary?: string };
}

const REGIONS: Record<RegionId, Region> = {
  bangalore: {
    id: "bangalore",
    fallbackLabel: "Bengaluru centre (approximate — location unavailable)",
    lat: 12.9716,
    lng: 77.5946,
    countryCode: "91",
    emergency: { primary: "108", secondary: "112" },
  },
  peoria: {
    id: "peoria",
    fallbackLabel: "Peoria, IL (fallback)",
    lat: 40.6936,
    lng: -89.589,
    countryCode: "1",
    emergency: { primary: "911" },
  },
};

function pick(): Region {
  const id = (process.env.NEXT_PUBLIC_REGION ?? "bangalore").toLowerCase();
  return REGIONS[(id in REGIONS ? id : "bangalore") as RegionId];
}

export const REGION: Region = pick();
export { REGIONS };
