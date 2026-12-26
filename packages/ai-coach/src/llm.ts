import { ChatAnthropic } from "@langchain/anthropic";
import type { AIMessage, AIMessageChunk, BaseMessage } from "@langchain/core/messages";

export const DEFAULT_COACH_MODEL = "claude-sonnet-4-6";
export const DEFAULT_SMS_MODEL = "claude-haiku-4-5";

export interface ModelPricingCentsPerMillion {
  inputCentsPerMillion: number;
  outputCentsPerMillion: number;
}

/** Integer cents per 1,000,000 tokens for Anthropic Claude models. */
export const MODEL_PRICING_CENTS_PER_MILLION: Record<string, ModelPricingCentsPerMillion> = {
  "claude-sonnet-4-6": { inputCentsPerMillion: 300, outputCentsPerMillion: 1500 },
  "claude-haiku-4-5": { inputCentsPerMillion: 100, outputCentsPerMillion: 500 },
  "claude-haiku-4-5-20251001": { inputCentsPerMillion: 100, outputCentsPerMillion: 500 },
  "claude-opus-4-6": { inputCentsPerMillion: 1500, outputCentsPerMillion: 7500 },
  "claude-opus-4-5": { inputCentsPerMillion: 1500, outputCentsPerMillion: 7500 },
};

const FALLBACK_PRICING: ModelPricingCentsPerMillion = MODEL_PRICING_CENTS_PER_MILLION[DEFAULT_COACH_MODEL];

export function getModelPricing(model: string): ModelPricingCentsPerMillion {
  return MODEL_PRICING_CENTS_PER_MILLION[model] ?? FALLBACK_PRICING;
}

/**
 * Computes integer-cent cost for a completed LLM call.
 * Rounds up to the nearest cent when tokens > 0 so spend is never under-reported.
 */
export function calculateCallCostCents(model: string, inputTokens: number, outputTokens: number): number {
  if (!Number.isInteger(inputTokens) || inputTokens < 0 || !Number.isInteger(outputTokens) || outputTokens < 0) {
    throw new RangeError("Token counts must be non-negative integers");
  }
  if (inputTokens === 0 && outputTokens === 0) return 0;
  const pricing = getModelPricing(model);
  const exactCents =
    (inputTokens * pricing.inputCentsPerMillion + outputTokens * pricing.outputCentsPerMillion) / 1_000_000;
  return Math.max(1, Math.ceil(exactCents));
}

export function estimateCallCostCents(model: string, estimatedInputTokens: number, maxOutputTokens: number): number {
  return calculateCallCostCents(model, Math.max(0, Math.ceil(estimatedInputTokens)), Math.max(0, Math.ceil(maxOutputTokens)));
}

export interface CoachModelInvokeOptions {
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface CoachModel {
  readonly model: string;
  invoke(messages: BaseMessage[], options?: CoachModelInvokeOptions): Promise<AIMessage | AIMessageChunk>;
}

export interface CreateAnthropicCoachModelOptions {
  model?: string;
  apiKey?: string;
  maxTokens?: number;
  temperature?: number;
}

export function createAnthropicCoachModel(options: CreateAnthropicCoachModelOptions = {}): CoachModel {
  const model = options.model ?? DEFAULT_COACH_MODEL;
  const client = new ChatAnthropic({
    model,
    apiKey: options.apiKey,
    maxTokens: options.maxTokens ?? 1024,
    temperature: options.temperature ?? 0.3,
  });

  return {
    model,
    invoke(messages, invokeOptions) {
      return client.invoke(messages, {
        ...(invokeOptions?.maxTokens !== undefined ? { maxTokens: invokeOptions.maxTokens } : {}),
        ...(invokeOptions?.signal ? { signal: invokeOptions.signal } : {}),
      });
    },
  };
}

export function extractMessageText(message: AIMessage | AIMessageChunk): string {
  if (typeof message.content === "string") return message.content.trim();
  if (Array.isArray(message.content)) {
    return message.content
      .map((block) => {
        if (typeof block === "string") return block;
        if (block && typeof block === "object" && "text" in block && typeof block.text === "string") {
          return block.text;
        }
        return "";
      })
      .join("")
      .trim();
  }
  return "";
}

export function extractTokenUsage(message: AIMessage | AIMessageChunk): { inputTokens: number; outputTokens: number } {
  const meta = message.usage_metadata;
  if (meta && typeof meta.input_tokens === "number" && typeof meta.output_tokens === "number") {
    return {
      inputTokens: Math.max(0, Math.trunc(meta.input_tokens)),
      outputTokens: Math.max(0, Math.trunc(meta.output_tokens)),
    };
  }
  const rawUsage = (message.response_metadata as { usage?: { input_tokens?: number; output_tokens?: number } } | undefined)?.usage;
  return {
    inputTokens: Math.max(0, Math.trunc(rawUsage?.input_tokens ?? 0)),
    outputTokens: Math.max(0, Math.trunc(rawUsage?.output_tokens ?? 0)),
  };
}
