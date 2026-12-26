import { randomUUID } from "node:crypto";
import { AIMessage, HumanMessage, SystemMessage, type BaseMessage } from "@langchain/core/messages";
import { z } from "zod";
import {
  buildCoachSystemPrompt,
  chatTurnSchema,
  estimateTokensFromMessages,
  type CoachSafetySummary,
} from "./chat";
import type { AiCallCostRecord, CostLedger, TierCapCheck } from "./cost";
import {
  calculateCallCostCents,
  estimateCallCostCents,
  extractMessageText,
  extractTokenUsage,
  type CoachModel,
} from "./llm";
import {
  detectMedicalOrInjuryConcern,
  enforceOutputSafety,
  minimizePlayerContext,
  sanitizeUntrustedInput,
} from "./safety";

export const SMS_MAX_CHARS = 480;
const MAX_SMS_HISTORY_TURNS = 6;
const DEFAULT_SMS_MAX_OUTPUT_TOKENS = 200;

export const mmsClipSchema = z.object({
  clipId: z.string().trim().min(1).max(120),
  caption: z.string().trim().max(1000).optional(),
  analysisSummary: z.string().trim().min(1).max(2000).optional(),
  coachNote: z.string().trim().max(1000).optional(),
});
export type MmsClipContext = z.infer<typeof mmsClipSchema>;

export const smsCoachRequestSchema = z
  .object({
    player: z.record(z.string(), z.unknown()),
    body: z.string().trim().max(1600).default(""),
    history: z.array(chatTurnSchema).max(20).default([]),
    mmsClip: mmsClipSchema.optional(),
    callId: z.string().trim().min(1).optional(),
    now: z.date().optional(),
  })
  .refine((value) => value.body.length > 0 || value.mmsClip !== undefined, {
    message: "SMS coaching request requires a message body or an MMS clip",
  });
export type SmsCoachRequest = z.input<typeof smsCoachRequestSchema>;

export type SmsCoachFeature = "sms_chat" | "mms_video_review";

export type SmsCoachResult =
  | {
      status: "ok";
      feature: SmsCoachFeature;
      reply: string;
      autoSaveToApp: boolean;
      model: string;
      costRecord: AiCallCostRecord;
      remainingBudgetCents: number | null;
      safety: CoachSafetySummary;
    }
  | {
      status: "blocked";
      feature: SmsCoachFeature;
      reason: NonNullable<TierCapCheck["reason"]>;
      reply: string;
      autoSaveToApp: false;
      remainingBudgetCents: number | null;
      safety: CoachSafetySummary;
    };

export interface SmsCoachDeps {
  model: CoachModel;
  costLedger: CostLedger;
  maxOutputTokens?: number;
  maxReplyChars?: number;
  signal?: AbortSignal;
}

/** Strips Markdown formatting and caps length for SMS/Messages delivery. */
export function formatSmsReply(text: string, maxChars = SMS_MAX_CHARS): string {
  const plain = text
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, "").replace(/```/g, ""))
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{2,}/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

  if (plain.length <= maxChars) return plain;
  const slice = plain.slice(0, Math.max(0, maxChars - 3));
  const lastSpace = slice.lastIndexOf(" ");
  const cutoff = lastSpace > Math.floor(maxChars * 0.6) ? lastSpace : slice.length;
  return `${slice.slice(0, cutoff).trimEnd()}...`;
}

function formatSmsBlockedReply(
  feature: SmsCoachFeature,
  tier: "qualis" | "masters" | "grandSlam",
  reason: NonNullable<TierCapCheck["reason"]>,
): string {
  if (reason === "budget_exceeded") {
    return "You have reached your monthly AI Coach usage cap for this billing cycle.";
  }
  if (feature === "mms_video_review") {
    return "MMS video clip reviews are included with Grand Slam. Upgrade to Grand Slam to text video clips for AI feedback.";
  }
  if (tier === "qualis") {
    return "SMS AI Coach is available on Masters (25 texts/month) and Grand Slam (unlimited). Upgrade in Courtside to text your coach.";
  }
  return "You have reached your 25 SMS/month Masters limit. Upgrade to Grand Slam for unlimited SMS and MMS coaching.";
}

export async function runSmsCoach(request: SmsCoachRequest, deps: SmsCoachDeps): Promise<SmsCoachResult> {
  const parsed = smsCoachRequestSchema.parse(request);
  const player = minimizePlayerContext(parsed.player);
  const now = parsed.now ?? new Date();
  const feature: SmsCoachFeature = parsed.mmsClip ? "mms_video_review" : "sms_chat";
  const maxOutputTokens = deps.maxOutputTokens ?? DEFAULT_SMS_MAX_OUTPUT_TOKENS;
  const maxReplyChars = deps.maxReplyChars ?? SMS_MAX_CHARS;

  const matchedPatterns = new Set<string>();
  let flaggedInjection = false;
  const recordSanitization = (res: ReturnType<typeof sanitizeUntrustedInput>) => {
    if (res.flaggedInjection) flaggedInjection = true;
    for (const pattern of res.matchedPatterns) matchedPatterns.add(pattern);
    return res.wrapped;
  };

  const sanitizedBody = parsed.body ? recordSanitization(sanitizeUntrustedInput(parsed.body, "sms")) : "";
  const clipParts: string[] = [];
  if (parsed.mmsClip) {
    clipParts.push(`MMS clip ${parsed.mmsClip.clipId}`);
    if (parsed.mmsClip.caption) {
      clipParts.push(`Caption: ${recordSanitization(sanitizeUntrustedInput(parsed.mmsClip.caption, "caption"))}`);
    }
    if (parsed.mmsClip.analysisSummary) {
      clipParts.push(
        `Clip summary: ${recordSanitization(sanitizeUntrustedInput(parsed.mmsClip.analysisSummary, "caption"))}`,
      );
    }
    if (parsed.mmsClip.coachNote) {
      clipParts.push(`Coach note: ${recordSanitization(sanitizeUntrustedInput(parsed.mmsClip.coachNote, "coach_note"))}`);
    }
  }

  const combinedTextForConcern = [
    parsed.body,
    parsed.mmsClip?.caption ?? "",
    parsed.mmsClip?.analysisSummary ?? "",
    parsed.mmsClip?.coachNote ?? "",
  ].join("\n");
  const concern = detectMedicalOrInjuryConcern(combinedTextForConcern, player.injuries);

  const historyMessages: BaseMessage[] = parsed.history.slice(-MAX_SMS_HISTORY_TURNS).map((turn) => {
    if (turn.role === "user") {
      return new HumanMessage(recordSanitization(sanitizeUntrustedInput(turn.content, "sms")));
    }
    const checkedAssistant = sanitizeUntrustedInput(turn.content, "sms");
    return new AIMessage(checkedAssistant.flaggedInjection ? checkedAssistant.sanitized : turn.content);
  });

  const promptParts: string[] = [];
  if (clipParts.length > 0) promptParts.push(clipParts.join("\n"));
  if (sanitizedBody) promptParts.push(`Player SMS:\n${sanitizedBody}`);

  const messages: BaseMessage[] = [
    new SystemMessage(buildCoachSystemPrompt("sms", player, concern.hasInjuryContext)),
    ...historyMessages,
    new HumanMessage(promptParts.join("\n\n")),
  ];

  const estimatedCostCents = estimateCallCostCents(
    deps.model.model,
    estimateTokensFromMessages(messages),
    maxOutputTokens,
  );
  const capCheck = deps.costLedger.checkTierCap(
    player.playerId,
    player.tier,
    feature,
    estimatedCostCents,
    now,
  );

  if (!capCheck.allowed) {
    const reason = capCheck.reason ?? "feature_limit";
    return {
      status: "blocked",
      feature,
      reason,
      reply: formatSmsBlockedReply(feature, player.tier, reason),
      autoSaveToApp: false,
      remainingBudgetCents: capCheck.remainingBudgetCents,
      safety: {
        flaggedInjection,
        matchedPatterns: [...matchedPatterns],
        hasInjuryContext: concern.hasInjuryContext,
        requestsMedicalAdvice: concern.requestsMedicalAdvice,
        requiresProfessionalReferral: concern.requiresProfessionalReferral,
        referralNotice: concern.referralNotice,
        outputViolations: [],
      },
    };
  }

  if (parsed.mmsClip && !parsed.mmsClip.analysisSummary) {
    throw new Error("MMS video review requires clip analysisSummary before generating feedback");
  }

  const aiMessage = await deps.model.invoke(messages, {
    maxTokens: maxOutputTokens,
    signal: deps.signal,
  });

  const rawReply = extractMessageText(aiMessage);
  const { inputTokens, outputTokens } = extractTokenUsage(aiMessage);
  const costCents = calculateCallCostCents(deps.model.model, inputTokens, outputTokens);

  const costRecord: AiCallCostRecord = {
    callId: parsed.callId ?? randomUUID(),
    playerId: player.playerId,
    tier: player.tier,
    feature,
    model: deps.model.model,
    inputTokens,
    outputTokens,
    costCents,
    timestampIso: now.toISOString(),
  };
  deps.costLedger.logCall(costRecord);

  const outputSafety = enforceOutputSafety(rawReply, concern);
  const finalReply = outputSafety.safe ? formatSmsReply(outputSafety.text, maxReplyChars) : outputSafety.text;
  const remainingBudgetCents = deps.costLedger.checkTierCap(
    player.playerId,
    player.tier,
    feature,
    0,
    now,
  ).remainingBudgetCents;

  return {
    status: "ok",
    feature,
    reply: finalReply,
    autoSaveToApp: feature === "mms_video_review",
    model: deps.model.model,
    costRecord,
    remainingBudgetCents,
    safety: {
      flaggedInjection,
      matchedPatterns: [...matchedPatterns],
      hasInjuryContext: concern.hasInjuryContext,
      requestsMedicalAdvice: concern.requestsMedicalAdvice,
      requiresProfessionalReferral: concern.requiresProfessionalReferral,
      referralNotice: concern.referralNotice,
      outputViolations: outputSafety.violations,
    },
  };
}
