import { expect, it } from "vitest";
import { classifyPlaystyle, ConsentRequiredError } from "./playstyle";

const player = { playerId: "fixture", tier: "masters" };
const metrics = {
  firstServePct: 61, aceRate: 0.05, netApproachRate: 0.27, avgRallyLength: 6,
  winnerToErrorRatio: 1, defensiveRetrievalRate: 0.45,
};

it("uses serve consistency and ace rate to distinguish a dominant serve", () => {
  const input = { player, consentGranted: true, metrics: { ...metrics, aceRate: 0.12, avgRallyLength: 4 } };
  expect(classifyPlaystyle(input).playstyle).toBe("All-Court");
  expect(classifyPlaystyle({ ...input, metrics: { ...input.metrics, firstServePct: 67 } })).toMatchObject({
    playstyle: "Big Server", traits: expect.arrayContaining(["High ace rate"]),
  });
});

it("does not read metrics without explicit consent", () => {
  const input = {
    player, consentGranted: false,
    get metrics() { throw new Error("metrics were read"); },
  };
  expect(() => classifyPlaystyle(input)).toThrow(ConsentRequiredError);
  expect(() => classifyPlaystyle({ player })).toThrow(ConsentRequiredError);
});

it("rejects empty or invalid consented metrics", () => {
  expect(() => classifyPlaystyle({ player, consentGranted: true, metrics: {} })).toThrow();
  expect(() => classifyPlaystyle({ player, consentGranted: true, metrics: { ...metrics, aceRate: 1.1 } })).toThrow();
});
