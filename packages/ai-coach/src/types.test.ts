import { describe, expect, it } from "vitest";
import { PLAYSTYLE_TYPES, playstyleSchema, playerContextSchema } from "./index";

describe("AI Coach contracts", () => {
  it("accepts the six playstyles and a minimally populated context", () => {
    expect(PLAYSTYLE_TYPES.map((style) => playstyleSchema.parse(style))).toHaveLength(6);
    expect(playerContextSchema.parse({ playerId: "player-1", tier: "qualis" })).toEqual({
      playerId: "player-1", tier: "qualis", injuries: [],
    });
  });

  it("rejects unknown playstyles, blank player IDs or invalid context", () => {
    expect(playstyleSchema.safeParse("Net Rusher").success).toBe(false);
    expect(playerContextSchema.safeParse({ playerId: " ", tier: "qualis" }).success).toBe(false);
    expect(playerContextSchema.safeParse({ playerId: "player-1", tier: "free" }).success).toBe(false);
    expect(playerContextSchema.safeParse({ playerId: "player-1", tier: "qualis", utr: 30 }).success).toBe(false);
  });
});
