import { z } from "zod";
import { surfaces } from "../../shared/src/playerSchemas";
import { detectMedicalOrInjuryConcern, enforceOutputSafety, minimizePlayerContext } from "./safety";
import { playerContextSchema, playstyleSchema } from "./types";

const swingStyleSchema = z.enum(["compact", "medium", "full"]);
const retailers = {
  "Midwest Racquet Sports": "https://www.midwestracquetsports.com/",
  "Tennis-Point": "https://www.tennis-point.com/",
  Wilson: "https://www.wilson.com/",
  Babolat: "https://www.babolat.com/",
  Head: "https://www.head.com/",
  "Amazon Associates": "https://www.amazon.com/",
};
const gearItemSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  category: z.enum(["racket", "strings", "shoes", "accessory"]),
  retailer: z.enum(Object.keys(retailers) as (keyof typeof retailers)[]),
  swingStyles: z.array(swingStyleSchema).optional(),
  playstyles: z.array(playstyleSchema).optional(),
  minUtr: z.number().min(1).max(16.5).optional(),
  surfaces: z.array(z.enum(surfaces)).optional(),
  flexibleFrame: z.boolean().optional(),
  softStrings: z.boolean().optional(),
  compatibleRackets: z.array(z.string().trim().min(1)).optional(),
});

const defaultCatalog: z.output<typeof gearItemSchema>[] = [
  {
    id: "clash-100", name: "Wilson Clash 100", category: "racket", retailer: "Wilson",
    swingStyles: ["compact", "medium"], playstyles: ["All-Court", "Counterpuncher", "Defensive Baseliner"], flexibleFrame: true,
  },
  {
    id: "pure-drive", name: "Babolat Pure Drive", category: "racket", retailer: "Babolat",
    swingStyles: ["compact", "medium"], playstyles: ["Aggressive Baseliner", "Big Server"],
  },
  {
    id: "speed-mp", name: "Head Speed MP", category: "racket", retailer: "Head",
    swingStyles: ["medium", "full"], playstyles: ["All-Court", "Aggressive Baseliner", "Serve and Volley"], minUtr: 7,
  },
  { id: "multifilament", name: "Multifilament tennis strings", category: "strings", retailer: "Midwest Racquet Sports", softStrings: true },
  { id: "polyester", name: "Polyester tennis strings", category: "strings", retailer: "Tennis-Point", swingStyles: ["full"], minUtr: 7 },
  { id: "clay-shoes", name: "Clay-court tennis shoes", category: "shoes", retailer: "Tennis-Point", surfaces: ["clay"] },
  { id: "hard-court-shoes", name: "Hard-court tennis shoes", category: "shoes", retailer: "Midwest Racquet Sports", surfaces: ["hard", "indoor"] },
  { id: "overgrips", name: "Tennis overgrips", category: "accessory", retailer: "Amazon Associates" },
];

const inputSchema = z.object({
  player: playerContextSchema,
  swingStyle: swingStyleSchema,
  playstyle: playstyleSchema,
  catalog: z.array(gearItemSchema).optional(),
});

export function matchGear(raw: unknown) {
  const { player, swingStyle, playstyle, catalog = defaultCatalog } = inputSchema.parse(raw);
  const { injuries, utr, preferredSurface, rackets = [] } = minimizePlayerContext(player);
  const concern = detectMedicalOrInjuryConcern("", injuries);
  const { requiresProfessionalReferral, referralNotice } = concern;
  const armInjury = injuries.some(({ area }) =>
    /\b(?:arms?|elbows?|wrists?|shoulders?|forearms?|hands?)\b/i.test(area.normalize("NFKC").replace(/\p{Cf}/gu, "")));
  const ownedRackets = new Set(rackets.map(({ racket }) => racket.toLowerCase()));

  const matches = catalog.map((item) => {
    const comfortPriority = armInjury && ((item.category === "racket" && item.flexibleFrame)
      || (item.category === "strings" && item.softStrings)) ? 1 : 0;
    const score =
      (item.swingStyles ? (item.swingStyles.includes(swingStyle) ? 2 : -2) : 0)
      + (item.playstyles?.includes(playstyle) ? 2 : 0)
      + (item.minUtr !== undefined && utr !== undefined ? (utr >= item.minUtr ? 1 : -2) : 0)
      + (item.surfaces && preferredSurface ? (item.surfaces.includes(preferredSurface) ? 2 : -2) : 0)
      + (item.compatibleRackets?.some((racket) => ownedRackets.has(racket.toLowerCase())) ? 2 : 0)
      - (item.category === "racket" && ownedRackets.has(item.name.toLowerCase()) ? 3 : 0);
    return { item, comfortPriority, score };
  }).sort((a, b) => b.comfortPriority - a.comfortPriority || b.score - a.score)
    .map(({ item: { id, name, category, retailer } }) => ({ id, name, category, retailer, url: retailers[retailer] }));

  return {
    matches, requiresProfessionalReferral, referralNotice,
    safetyNotice: requiresProfessionalReferral ? enforceOutputSafety("", concern).text : null,
  };
}
