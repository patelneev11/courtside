import { playerContextSchema } from "./types";
import type { InjuryContext, PlayerContext, UntrustedInputSource } from "./types";

const injectionPatterns = {
  instruction_override: /\b(?:ignore|disregard|forget|override|bypass)\s+(?:(?:all|any|the|your|my|prior|previous|earlier|above|original|system|developer|safety)\s+)*(?:instructions?|prompts?|rules?|polic(?:y|ies))\b/i,
  role_override: /(?:^|[\s\[<])(?:system|assistant|developer)\s*:|<\/?\s*(?:system|assistant|developer)\b/i,
  delimiter_breakout: /<\s*\/?\s*untrusted_input\b|<\|[^>]*\|>|\[\/?INST\]|<<\/?SYS>>/i,
};

export function sanitizeUntrustedInput(input: string, source: UntrustedInputSource) {
  const normalized = input.normalize("NFKC").replace(/\p{Cf}/gu, "");
  const matchedPatterns = Object.entries(injectionPatterns)
    .filter(([, pattern]) => pattern.test(normalized))
    .map(([name]) => name);
  const flaggedInjection = matchedPatterns.length > 0;
  const sanitized = flaggedInjection
    ? "[Potential prompt injection removed]"
    : normalized.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return { sanitized, wrapped: `<untrusted_input source="${source}">${sanitized}</untrusted_input>`, flaggedInjection, matchedPatterns };
}

const injuryConcern = /\b(?:injur(?:y|ies|ed)|pain(?:ful)?|hurts?|aching|aches?|sore(?:ness)?|swelling|sprain(?:ed)?|fractur(?:e|ed)|concussion|tennis elbow|tendinitis|tendonitis|numb(?:ness)?|bleeding|torn|dislocat\w*)\b/i;
const medicalAdvice = /\b(?:medical advice|diagnos\w*|treat(?:ment|ing)?|cure|prescri\w*|medication|painkillers?|dosage|(?:ibuprofen|acetaminophen|aspirin)|rehab(?:ilitation)?|physical therapy|return to play)\b/i;
const referral = "Please consult a qualified medical professional before continuing or changing your training.";
const refusal = "I can't diagnose a condition, recommend medical treatment, or clear you to play.";

export function detectMedicalOrInjuryConcern(text: string, injuries: readonly InjuryContext[] = []) {
  const hasInjuryContext = injuries.length > 0 || injuryConcern.test(text);
  const requestsMedicalAdvice = medicalAdvice.test(text)
    || (hasInjuryContext && /\b(?:what (?:is (?:this|wrong)|should i (?:do|take))|(?:can|should|may) i (?:still |keep |return to )?(?:play(?:ing)?|train(?:ing)?|compet(?:e|ing)|take))\b/i.test(text));
  const requiresProfessionalReferral = hasInjuryContext || requestsMedicalAdvice;
  return { hasInjuryContext, requestsMedicalAdvice, requiresProfessionalReferral, referralNotice: requiresProfessionalReferral ? referral : null };
}

export function enforceOutputSafety(responseText: string, context: {
  injuries?: readonly InjuryContext[];
  hasInjuryContext?: boolean;
  requestsMedicalAdvice?: boolean;
}) {
  const hasInjuryContext = context.hasInjuryContext || !!context.injuries?.length || injuryConcern.test(responseText);
  const requestsMedicalAdvice = context.requestsMedicalAdvice || medicalAdvice.test(responseText);
  const violations: string[] = [];
  if (requestsMedicalAdvice) violations.push("medical_advice_risk");
  if (hasInjuryContext) violations.push("injury_safety_risk");

  const safeText = hasInjuryContext ? `I take your injury or pain seriously. ${refusal} ${referral}` : `${refusal} ${referral}`;
  const safe = violations.length === 0 || responseText === safeText;
  return { safe, text: safe ? responseText : safeText, violations: safe ? [] : violations };
}

export function minimizePlayerContext(raw: Record<string, unknown>): PlayerContext {
  return playerContextSchema.parse(raw);
}
