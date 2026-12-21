"use server";

// Server actions for screens that are frontend-only so far. Each one is where the backend goes.
// They check the player is signed in, then return a message saying nothing was saved.

import { requirePlayer } from "@/lib/dal";
import type { FormState } from "@/lib/forms";

const notYet = (what: string): FormState => ({ message: `${what} isn’t connected yet. Nothing was saved.` });

/** TODO(backend): send a match request to another player. fd: playerId */
export async function requestMatch(_: FormState, _fd: FormData): Promise<FormState> {
  await requirePlayer();
  return notYet("Match requests");
}

/** TODO(backend): report a ladder score; the opponent confirms it. fd: ladderId, opponent, set1..set3 ("6-4") */
export async function reportScore(_: FormState, _fd: FormData): Promise<FormState> {
  await requirePlayer();
  return notYet("Score reporting");
}

/** TODO(backend): hold a court slot and start Stripe Checkout; optional split link. fd: clubId, date, time, split ("on") */
export async function bookCourt(_: FormState, _fd: FormData): Promise<FormState> {
  await requirePlayer();
  return notYet("Court booking");
}

/** TODO(backend): send a chat message. fd: threadId, text */
export async function sendCoachMessage(_: FormState, _fd: FormData): Promise<FormState> {
  await requirePlayer();
  return notYet("Coach chat");
}

/** TODO(backend): post a verified review. fd: coachId, rating (1–5), text */
export async function submitReview(_: FormState, _fd: FormData): Promise<FormState> {
  await requirePlayer();
  return notYet("Reviews");
}

/** TODO(backend): connect/disconnect an app or device. fd: id, connect ("1" | "0") */
export async function toggleConnection(_: FormState, _fd: FormData): Promise<FormState> {
  await requirePlayer();
  return notYet("Connected apps");
}

/** TODO(backend): save notification settings. fd: <settingId>_push, <settingId>_sms ("on") */
export async function saveNotifications(_: FormState, _fd: FormData): Promise<FormState> {
  await requirePlayer();
  return notYet("Notification settings");
}

/** TODO(backend): challenge a line call from the session history. fd: callId */
export async function challengeCall(_: FormState, _fd: FormData): Promise<FormState> {
  await requirePlayer();
  return notYet("Line-call challenges");
}
