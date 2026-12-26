import { expect, it } from "vitest";
import { matchGear } from "./gear";

const player = { playerId: "fixture", tier: "masters", utr: 9 };
const input = { player, swingStyle: "full", playstyle: "Aggressive Baseliner" };

it("uses swing style, playstyle and UTR to rank rackets", () => {
  const topRacket = (input: unknown) => matchGear(input).matches.find(({ category }) => category === "racket")?.id;
  expect(topRacket(input)).toBe("speed-mp");
  expect(topRacket({ ...input, swingStyle: "compact" })).toBe("pure-drive");
  expect(topRacket({ ...input, player: { ...player, utr: 3 }, swingStyle: "medium" })).toBe("pure-drive");
});

it("places a flexible frame and softer strings first with a stated arm injury", () => {
  const result = matchGear({ ...input, player: { ...player, injuries: [{ area: "right elbow" }] } });
  expect(result.matches.slice(0, 2).map(({ id }) => id).sort()).toEqual(["clash-100", "multifilament"]);
  expect(result).toMatchObject({ requiresProfessionalReferral: true, referralNotice: expect.stringContaining("medical professional") });
});

it("uses preferred surface and bag compatibility with a supplied catalog", () => {
  const catalog = [
    { id: "hard", name: "Hard shoes", surfaces: ["hard"], category: "shoes", retailer: "Tennis-Point" },
    { id: "clay", name: "Clay shoes", surfaces: ["clay"], category: "shoes", retailer: "Tennis-Point" },
    { id: "other", name: "Other strings", compatibleRackets: ["Head Speed MP"], category: "strings", retailer: "Head" },
    { id: "match", name: "Compatible strings", compatibleRackets: ["Wilson Clash 100"], category: "strings", retailer: "Wilson" },
  ];
  const result = matchGear({
    ...input, catalog, player: {
      ...player, preferredSurface: "clay",
      rackets: [{ racket: "Wilson Clash 100", strings: "", mainsLbs: null, crossesLbs: null }],
    },
  });
  expect(result.matches.map(({ id }) => id)).toEqual(["clay", "match", "other", "hard"]);
  expect(result.matches[1].url).toBe("https://www.wilson.com/");
});

it("returns no matches for an empty catalog and rejects an unsupported retailer", () => {
  expect(matchGear({ ...input, catalog: [] }).matches).toEqual([]);
  expect(() => matchGear({
    ...input, catalog: [{ id: "unknown", name: "Unknown", category: "racket", retailer: "https://example.test" }],
  })).toThrow();
});
