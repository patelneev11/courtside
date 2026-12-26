import { AIMessage } from "@langchain/core/messages";
import { describe, expect, it } from "vitest";
import {
  calculateCallCostCents,
  createAnthropicCoachModel,
  DEFAULT_COACH_MODEL,
  DEFAULT_SMS_MODEL,
  estimateCallCostCents,
  extractMessageText,
  extractTokenUsage,
} from "./index";

describe("LLM model helpers and cost calculation", () => {
  it("computes integer-cent costs with ceiling rounding and zero for zero tokens", () => {
    expect(calculateCallCostCents(DEFAULT_COACH_MODEL, 0, 0)).toBe(0);
    expect(calculateCallCostCents(DEFAULT_COACH_MODEL, 100, 50)).toBe(1);
    expect(calculateCallCostCents(DEFAULT_COACH_MODEL, 1_000_000, 0)).toBe(300);
    expect(calculateCallCostCents(DEFAULT_COACH_MODEL, 0, 1_000_000)).toBe(1500);
    expect(calculateCallCostCents(DEFAULT_SMS_MODEL, 1_000_000, 1_000_000)).toBe(600);
    expect(estimateCallCostCents(DEFAULT_SMS_MODEL, 500, 200)).toBe(1);
  });

  it("rejects negative or non-integer token counts", () => {
    expect(() => calculateCallCostCents(DEFAULT_COACH_MODEL, -1, 0)).toThrow(RangeError);
    expect(() => calculateCallCostCents(DEFAULT_COACH_MODEL, 1.5, 0)).toThrow(RangeError);
  });

  it("extracts text and token usage from LangChain AIMessage shapes", () => {
    const stringMsg = new AIMessage({
      content: "  Keep your toss slightly in front.  ",
      usage_metadata: { input_tokens: 120, output_tokens: 40, total_tokens: 160 },
    });
    expect(extractMessageText(stringMsg)).toBe("Keep your toss slightly in front.");
    expect(extractTokenUsage(stringMsg)).toEqual({ inputTokens: 120, outputTokens: 40 });

    const blockMsg = new AIMessage({
      content: [{ type: "text", text: "Step into " }, { type: "text", text: "the court." }],
      response_metadata: { usage: { input_tokens: 80, output_tokens: 20 } },
    });
    expect(extractMessageText(blockMsg)).toBe("Step into the court.");
    expect(extractTokenUsage(blockMsg)).toEqual({ inputTokens: 80, outputTokens: 20 });
  });

  it("creates a ChatAnthropic-backed CoachModel with configured model id", () => {
    const coachModel = createAnthropicCoachModel({ model: DEFAULT_SMS_MODEL, apiKey: "test-key" });
    expect(coachModel.model).toBe(DEFAULT_SMS_MODEL);
    expect(typeof coachModel.invoke).toBe("function");
  });
});
