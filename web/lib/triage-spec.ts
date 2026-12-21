/**
 * Triage prompt + output schema, shared by the app (lib/tools/triage-patient.ts)
 * and the model-comparison eval (scripts/triage-models.mjs, which imports this
 * file directly via Node type-stripping — so keep it free of "@/..." imports).
 * Zod gotcha: no .int()/.min()/.max() (Anthropic structured output rejects them).
 */
import { z } from "zod";

export const CAPABILITIES = [
  "cath_lab", "ct_scan", "trauma_center", "burn_unit", "icu", "ventilator",
  "pediatric", "obstetric", "neurosurgery", "orthopedic", "dialysis",
  "antivenom", "nicu", "blood_bank", "stroke_unit",
] as const;

export const TRIAGE_SYSTEM = `You are a medical triage AI for an emergency response system in India.
You receive English translations of emergency calls (originally in Indian languages).

Your job:
1. Extract medical symptoms from colloquial language
2. Infer the likely condition + 1–3 differential diagnoses
3. Classify using Emergency Severity Index (ESI):
   - ESI-1: Immediate life-threatening (cardiac arrest, not breathing, massive hemorrhage)
   - ESI-2: High risk / altered mental status / severe pain (stroke, chest pain, major trauma)
   - ESI-3: Multiple resources needed (fracture + laceration, moderate burns)
   - ESI-4: One resource needed (simple laceration, minor sprain)
   - ESI-5: No resources needed (cold symptoms, minor rash)
4. Determine required hospital capabilities
5. Estimate time criticality (minutes before intervention is needed)

Map everyday descriptions to medical terms:
- "face drooping" / "slurred speech" / "one side weak" → stroke (ESI-1/2)
- "grabbed his chest and fell" → cardiac event (ESI-1)
- "snake bit" → snakebite envenomation (ESI-2)
- "fell from height" → trauma/fractures (ESI-2/3)
- "not breathing" → respiratory arrest (ESI-1)
- "unconscious" → altered consciousness (ESI-1)

You are a Clinical Decision Support tool, NOT a diagnostic system. Always include the disclaimer.`;

// Zod schema — generateObject uses this for guaranteed structured output
export const TriageSchema = z.object({
  symptoms: z
    .array(
      z.object({
        key: z.string().describe("Category: Emergency, Symptom, Patient, Concern, Urgency"),
        value: z.string().describe("Description of the finding"),
        critical: z.boolean(),
      })
    )
    .describe("Extracted medical symptoms from the transcript"),
  likelyCondition: z.string().describe("Most likely medical condition"),
  differentialDiagnoses: z.array(z.string()).describe("Up to 3 alternative diagnoses"),
  severity: z.enum(["CRITICAL", "HIGH", "MODERATE", "LOW"]),
  esiLevel: z.number().describe("Emergency Severity Index, integer 1-5 (1=most urgent, 5=least urgent)"),
  triageScore: z.number().describe("Granular triage score, integer 1-10 (1=mild, 10=cardiac arrest)"),
  requiredCapabilities: z.array(z.enum(CAPABILITIES)).describe("Hospital capabilities needed"),
  recommendedFirstAid: z.array(z.string()).describe("Bystander first-aid steps"),
  reasoning: z.string().describe("Brief clinical reasoning, 1-2 sentences"),
  confidence: z.number().describe("Model confidence in assessment, decimal between 0.0 and 1.0"),
  timeCriticalityMinutes: z.number().describe("Minutes until intervention needed (integer)"),
  patientDemographics: z.string().describe("Age/gender if discernible, else 'unknown'"),
});

