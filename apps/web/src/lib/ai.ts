import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { and, count, eq, gte } from "drizzle-orm";
import { PLAYER_TIERS, todayIn, zonedTimeToUtc } from "@courtside/shared";
import { db } from "@/db";
import { aiUsage, type playerProfiles } from "@/db/schema";

type Player = typeof playerProfiles.$inferSelect;

export const AI_MODEL = "claude-opus-5-5";

const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
/** null until ANTHROPIC_API_KEY is set. */
export const anthropic = apiKey ? new Anthropic({ apiKey }) : null;

/** On a safety decline, the API reruns the request on a fallback model it picks. */
export const fallbackParams = {
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default",
} as const;

/** How many AI analyses the player has used this calendar month (in their timezone). */
export async function aiAnalysesThisMonth(player: Player): Promise<number> {
  const monthStart = zonedTimeToUtc(`${todayIn(player.timezone).slice(0, 8)}01`, "00:00", player.timezone);
  const [row] = await db
    .select({ n: count() })
    .from(aiUsage)
    .where(and(eq(aiUsage.playerId, player.userId), gte(aiUsage.createdAt, monthStart)));
  return row.n;
}

/** null if the player may run another analysis, otherwise the reason they can't. */
export async function aiBlockedReason(player: Player): Promise<string | null> {
  if (!anthropic) return "The AI Coach isn’t set up yet (no Anthropic key).";
  const cap = PLAYER_TIERS[player.tier].aiAnalysesPerMonth;
  if (cap === null) return null;
  if ((await aiAnalysesThisMonth(player)) >= cap) {
    return `You’ve used your ${cap} AI analyses for this month. Upgrade to Masters for more.`;
  }
  return null;
}

export async function recordAiUse(playerId: string, kind: "chat" | "drill" | "workout") {
  await db.insert(aiUsage).values({ playerId, kind });
}

/** The text of a response, or a friendly message if the model declined. */
export function responseText(msg: Anthropic.Beta.BetaMessage): string {
  if (msg.stop_reason === "refusal") return "I can’t help with that one. Try asking about your tennis.";
  return msg.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

export function describePlayer(p: Player): string {
  return [
    `Name: ${p.displayName}`,
    `UTR: ${p.utr ?? "unknown"}`,
    `Plays ${p.dominantHand}-handed with a ${p.backhand} backhand`,
    `Prefers ${p.preferredSurface} courts`,
    `Based in ${p.homeLocation}`,
  ].join("\n");
}
