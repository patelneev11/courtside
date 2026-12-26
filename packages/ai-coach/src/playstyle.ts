import { z } from "zod";
import { PLAYSTYLE_TYPES, playerContextSchema, type Playstyle } from "./types";

const rate = z.number().min(0).max(1);
const inputSchema = z.object({
  player: playerContextSchema,
  consentGranted: z.literal(true),
  metrics: z.object({
    firstServePct: z.number().min(0).max(100),
    aceRate: rate,
    netApproachRate: rate,
    avgRallyLength: z.number().min(1),
    winnerToErrorRatio: z.number().nonnegative(),
    defensiveRetrievalRate: rate,
  }),
});

export class ConsentRequiredError extends Error {
  constructor() {
    super("Consent is required before analyzing match or activity data.");
    this.name = "ConsentRequiredError";
  }
}

const profiles = {
  "Aggressive Baseliner": {
    traits: ["Early contact", "Looks to dictate from the baseline"],
    strengths: ["First-strike groundstrokes", "Creates winners from neutral balls"],
    weaknesses: ["Can rush on low-percentage targets", "May leave space after attacking"],
    summary: "Your groundstrokes do the most to set the pace from the baseline.",
  },
  "Defensive Baseliner": {
    traits: ["Extended rallies", "Prioritizes deep, safe targets"],
    strengths: ["Retrieval", "Baseline consistency"],
    weaknesses: ["Can concede court position", "May miss chances to attack short balls"],
    summary: "Your results point to extending points and pressuring opponents through consistency.",
  },
  Counterpuncher: {
    traits: ["Absorbs pace", "Turns defense into offense"],
    strengths: ["Retrieval under pressure", "Redirects pace into openings"],
    weaknesses: ["May rely on opponents to create pace", "Can get pinned deep"],
    summary: "Your retrieval and finishing numbers suggest you turn pressure into opportunities.",
  },
  "All-Court": {
    traits: ["Varies court position", "Mixes baseline and net play"],
    strengths: ["Adapts to different point patterns", "Can finish from multiple zones"],
    weaknesses: ["Transition decisions can be inconsistent", "May lack a reliable point starter"],
    summary: "No single pattern dominates your metrics; your game fits a mix of baseline and forward play.",
  },
  "Serve and Volley": {
    traits: ["Moves forward frequently", "Looks to finish with a first volley"],
    strengths: ["Net pressure", "Shortens points with forward movement"],
    weaknesses: ["Exposed to low returns and lobs", "Relies on sound first volleys"],
    summary: "Frequent approaches and shorter points fit a forward, serve-and-volley game.",
  },
  "Big Server": {
    traits: ["High ace rate", "Uses the serve to set up short points"],
    strengths: ["Wins free points", "Takes control with the first ball"],
    weaknesses: ["Can be vulnerable on second serves", "May have fewer options in long rallies"],
    summary: "Your serve stands out as the main way you take control of points.",
  },
} satisfies Record<Playstyle, { traits: string[]; strengths: string[]; weaknesses: string[]; summary: string }>;

export function classifyPlaystyle(raw: unknown) {
  if (typeof raw !== "object" || raw === null || !("consentGranted" in raw) || raw.consentGranted !== true) {
    throw new ConsentRequiredError();
  }
  const { metrics } = inputSchema.parse(raw);
  const { firstServePct, aceRate, netApproachRate, avgRallyLength, winnerToErrorRatio, defensiveRetrievalRate } = metrics;

  const playstyle = netApproachRate >= 0.4 && avgRallyLength <= 5 ? PLAYSTYLE_TYPES[4]
    : (aceRate >= 0.15 || (aceRate >= 0.1 && firstServePct >= 65)) && avgRallyLength <= 5 ? PLAYSTYLE_TYPES[5]
    : defensiveRetrievalRate >= 0.65 && winnerToErrorRatio >= 1 && avgRallyLength >= 5 ? PLAYSTYLE_TYPES[2]
    : defensiveRetrievalRate >= 0.55 && avgRallyLength >= 7 ? PLAYSTYLE_TYPES[1]
    : winnerToErrorRatio >= 1.25 && netApproachRate < 0.25 ? PLAYSTYLE_TYPES[0]
    : PLAYSTYLE_TYPES[3];
  const { traits, strengths, weaknesses, summary } = profiles[playstyle];
  return { playstyle, traits: [...traits], strengths: [...strengths], weaknesses: [...weaknesses], summary };
}
