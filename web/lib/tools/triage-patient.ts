import { tool, generateObject } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { z } from "zod";
import { TRIAGE_SYSTEM, TriageSchema } from "@/lib/triage-spec";
import type { Capability } from "@/lib/types";

export const triagePatient = tool({
  description:
    "Run medical triage on the caller's transcript. Returns ESI level (1=most urgent, 5=least), severity, required hospital capabilities, time criticality in minutes, and recommended first aid for bystanders. Call this FIRST before any dispatch action — every other tool depends on its output.",
  inputSchema: z.object({
    transcript: z
      .string()
      .describe("English transcript of the emergency call. Translate first if needed."),
    language: z
      .string()
      .default("en")
      .describe("Original language code: kn, hi, ta, te, en"),
  }),
  execute: async ({ transcript, language }) => {
    try {
      const { object } = await generateObject({
        model: anthropic("claude-haiku-4-5-20251001"),
        system: TRIAGE_SYSTEM,
        prompt: `Emergency call transcript (translated from ${language}):\n"${transcript}"`,
        schema: TriageSchema,
        maxRetries: 2,
      });

      return {
        ...object,
        requiredCapabilities: object.requiredCapabilities as Capability[],
        disclaimer: "AI-assisted triage — not a medical diagnosis. Final decisions made by medical professionals.",
        _card: {
          type: "triage",
          severity: object.severity,
          esi: object.esiLevel,
          condition: object.likelyCondition,
          timeWindow: object.timeCriticalityMinutes,
          capabilities: object.requiredCapabilities,
          firstAid: object.recommendedFirstAid,
          reasoning: object.reasoning,
          disclaimer: "AI-assisted triage — not a medical diagnosis.",
        },
      };
    } catch (err) {
      console.error("[triagePatient] error:", err);
      return {
        error: "Triage failed",
        message: (err as Error).message,
        severity: "HIGH" as const,
        esiLevel: 2 as const,
        requiredCapabilities: ["icu"] as Capability[],
        timeCriticalityMinutes: 15,
        disclaimer: "AI-assisted triage failed — escalate to human dispatcher immediately.",
      };
    }
  },
});
