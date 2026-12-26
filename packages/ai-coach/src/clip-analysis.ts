import { z } from "zod";
import type { CostLedger, TierCapCheck } from "./cost";
import { DEFAULT_CLIP_ANALYSIS_TIMEOUT_MS, InMemoryJobQueue, JobTimeoutError } from "./queue";
import { detectMedicalOrInjuryConcern, enforceOutputSafety, minimizePlayerContext, sanitizeUntrustedInput } from "./safety";
import { playerContextSchema } from "./types";

export const strokeTypeSchema = z.enum(["forehand", "backhand", "serve", "volley", "overhead"]);
export const strokePhaseSchema = z.enum(["unit_turn", "contact", "follow_through"]);
export type StrokeType = z.infer<typeof strokeTypeSchema>;
export type StrokePhase = z.infer<typeof strokePhaseSchema>;

export const clipAnalysisInputSchema = z.object({
  clipId: z.string().trim().min(1),
  playerContext: playerContextSchema.transform(minimizePlayerContext),
  durationMs: z.number().positive(),
  fps: z.number().positive(),
  strokeHint: strokeTypeSchema.optional(),
  caption: z.string().optional(),
  coachNote: z.string().optional(),
  estimatedCostCents: z.int().nonnegative().default(0),
  model: z.string().trim().min(1).default("pose-biomechanics-v1"),
});
export type ClipAnalysisInput = z.input<typeof clipAnalysisInputSchema>;

const coordinate = z.number().min(0).max(1);
const landmarkSchema = z.object({ x: coordinate, y: coordinate, confidence: coordinate.optional() });
export type PoseLandmark = z.infer<typeof landmarkSchema>;
const keypointsSchema = z.object({
  leftShoulder: landmarkSchema, rightShoulder: landmarkSchema,
  leftHip: landmarkSchema, rightHip: landmarkSchema,
  leftKnee: landmarkSchema, rightKnee: landmarkSchema,
  leftAnkle: landmarkSchema, rightAnkle: landmarkSchema,
  racketHead: landmarkSchema,
});
const poseFrameSchema = z.object({
  frameIndex: z.int().nonnegative(),
  timestampMs: z.number().nonnegative(),
  keypoints: keypointsSchema,
  ballContact: z.boolean().optional(),
  // Camera-plane scale for the tracked racket; uncalibrated footage has no physical-unit estimates.
  calibration: z.object({
    groundY: coordinate,
    xCmPerUnit: z.number().positive(),
    yCmPerUnit: z.number().positive(),
  }).optional(),
  idealKeypoints: keypointsSchema.optional(),
});
export type PoseFrame = z.infer<typeof poseFrameSchema>;

export interface PoseProvider {
  readonly name: string;
  extractPoseFrames(input: ClipAnalysisInput, signal: AbortSignal): Promise<PoseFrame[]>;
}

type Point = Pick<PoseLandmark, "x" | "y">;
type Keypoints = PoseFrame["keypoints"];
type JointAngles = {
  shoulderRotationDeg: number;
  hipTurnDeg: number;
  kneeBendDeg: number;
};

export interface BiomechanicsMetrics extends JointAngles {
  contactPointHeightCm: number | null;
  racketHeadSpeedKmh: number | null;
  swingPath: Array<Point & { timestampMs: number }>;
}

type ScrubberMarker = { phase: StrokePhase; frameIndex: number; timestampMs: number };
type CalloutMetric = Exclude<keyof BiomechanicsMetrics, "swingPath">;
type SilhouettePose = Omit<ScrubberMarker, "phase"> & { keypoints: Keypoints; angles: JointAngles };
const palette = {
  day: { primary: "#C85A32", secondary: "#1B4332" },
  night: { primary: "#E06D44", secondary: "#245943" },
} as const;

export interface HudOverlay {
  palette: typeof palette;
  trackingLines: Array<{
    type: "shoulder_rotation" | "hip_turn" | "knee_bend" | "racket_swing_path";
    points: Array<Point & { timestampMs: number }>;
    colorRole: "primary" | "secondary";
  }>;
  callouts: Array<{
    metric: CalloutMetric; value: number; unit: "deg" | "cm" | "km/h"; anchor: Point; frameIndex: number;
  }>;
  scrubberMarkers: ScrubberMarker[];
  silhouetteComparison: { format: "filled_silhouette"; player: SilhouettePose[]; ideal: SilhouettePose[] | null };
}

export interface ClipAnalysisResult {
  clipId: string;
  strokeType: StrokeType;
  metrics: BiomechanicsMetrics;
  hud: HudOverlay;
  feedback: string;
  safety: { flaggedInjection: boolean; requiresProfessionalReferral: boolean };
  provider: string;
  processingMs: number;
}

export interface ClipAnalysisDependencies {
  poseProvider: PoseProvider;
  costLedger: CostLedger;
}

export class TierCapExceededError extends Error {
  constructor(readonly reason: TierCapCheck["reason"]) {
    super(`Clip analysis tier cap exceeded${reason ? `: ${reason}` : ""}`);
    this.name = "TierCapExceededError";
  }
}

const CLIP_DEADLINE_MS = DEFAULT_CLIP_ANALYSIS_TIMEOUT_MS - 1;
const toDegrees = 180 / Math.PI;
const point = ({ x, y }: Point): Point => ({ x, y });
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function projectedTilt(a: Point, b: Point): number {
  return Math.atan2(Math.abs(a.y - b.y), Math.abs(a.x - b.x)) * toDegrees;
}

function kneeFlexion(hip: Point, knee: Point, ankle: Point): number {
  const ax = hip.x - knee.x;
  const ay = hip.y - knee.y;
  const bx = ankle.x - knee.x;
  const by = ankle.y - knee.y;
  if (distance(hip, knee) === 0 || distance(ankle, knee) === 0) throw new Error("Degenerate knee pose");
  return 180 - Math.atan2(Math.abs(ax * by - ay * bx), ax * bx + ay * by) * toDegrees;
}

function jointAngles(k: Keypoints): JointAngles {
  return {
    shoulderRotationDeg: projectedTilt(k.leftShoulder, k.rightShoulder),
    hipTurnDeg: projectedTilt(k.leftHip, k.rightHip),
    kneeBendDeg: (kneeFlexion(k.leftHip, k.leftKnee, k.leftAnkle) + kneeFlexion(k.rightHip, k.rightKnee, k.rightAnkle)) / 2,
  };
}

function bestFrame(start: number, end: number, score: (i: number) => number): number {
  let best = start;
  let bestScore = -Infinity;
  for (let i = start; i < end; i++) {
    const current = score(i);
    if (current > bestScore) {
      best = i;
      bestScore = current;
    }
  }
  return best;
}

function racketPoints(frames: PoseFrame[], i: number) {
  const before = frames[Math.max(0, i - 1)];
  const after = frames[Math.min(frames.length - 1, i + 1)];
  return { a: before.keypoints.racketHead, b: after.keypoints.racketHead, elapsedMs: after.timestampMs - before.timestampMs };
}

function strokeMarkers(frames: PoseFrame[], angles: JointAngles[]) {
  const last = frames.length - 1;
  const markedContact = frames.findIndex(({ ballContact }) => ballContact);
  const contact = markedContact >= 0 ? markedContact : bestFrame(1, last, (i) => {
    const { a, b, elapsedMs } = racketPoints(frames, i);
    return distance(a, b) / elapsedMs;
  });
  const unitTurn = contact === 0 ? 0 : bestFrame(0, contact, (i) => angles[i].shoulderRotationDeg + angles[i].hipTurnDeg);
  const followThrough = contact === last ? last : bestFrame(contact + 1, frames.length, (i) =>
    distance(frames[contact].keypoints.racketHead, frames[i].keypoints.racketHead));
  return { unit_turn: frames[unitTurn], contact: frames[contact], follow_through: frames[followThrough], contactIndex: contact };
}

function classifyStroke(prep: Keypoints, contact: Keypoints, dominantHand: "left" | "right"): StrokeType {
  const shoulderY = midpoint(contact.leftShoulder, contact.rightShoulder).y;
  const prepShoulderY = midpoint(prep.leftShoulder, prep.rightShoulder).y;
  if (contact.racketHead.y < shoulderY) return prep.racketHead.y > prepShoulderY ? "serve" : "overhead";
  if (distance(prep.racketHead, contact.racketHead) < distance(prep.leftShoulder, prep.rightShoulder)) return "volley";
  const dominantHip = dominantHand === "left" ? prep.leftHip : prep.rightHip;
  const otherHip = dominantHand === "left" ? prep.rightHip : prep.leftHip;
  return distance(prep.racketHead, dominantHip) <= distance(prep.racketHead, otherHip) ? "forehand" : "backhand";
}

function frameMetrics(frames: PoseFrame[], angles: JointAngles, i: number, contactIndex: number) {
  const { calibration, keypoints } = frames[i];
  const { a, b, elapsedMs } = racketPoints(frames, i);
  const segmentLengthCm = (from: Point, to: Point, scale: NonNullable<PoseFrame["calibration"]>) =>
    Math.hypot((to.x - from.x) * scale.xCmPerUnit, (to.y - from.y) * scale.yCmPerUnit);
  return {
    ...angles,
    contactPointHeightCm: calibration && i === contactIndex && keypoints.racketHead.y <= calibration.groundY
      ? (calibration.groundY - keypoints.racketHead.y) * calibration.yCmPerUnit : null,
    racketHeadSpeedKmh: calibration
      ? (segmentLengthCm(a, keypoints.racketHead, calibration) + segmentLengthCm(keypoints.racketHead, b, calibration)) / elapsedMs * 36
      : null,
  };
}

function buildHud(
  frames: PoseFrame[], measurements: ReturnType<typeof frameMetrics>[], swingPath: BiomechanicsMetrics["swingPath"],
  phases: Record<StrokePhase, PoseFrame>,
): HudOverlay {
  const trackingLines: HudOverlay["trackingLines"] = [];
  const callouts: HudOverlay["callouts"] = [];
  const line = (
    type: HudOverlay["trackingLines"][number]["type"], colorRole: "primary" | "secondary",
    points: Point[], timestampMs: number,
  ) => trackingLines.push({ type, colorRole, points: points.map((p) => ({ ...point(p), timestampMs })) });
  frames.forEach(({ keypoints: k, timestampMs, frameIndex }, i) => {
    line("shoulder_rotation", "primary", [k.leftShoulder, k.rightShoulder], timestampMs);
    line("hip_turn", "secondary", [k.leftHip, k.rightHip], timestampMs);
    line("knee_bend", "secondary", [k.leftHip, k.leftKnee, k.leftAnkle], timestampMs);
    line("knee_bend", "secondary", [k.rightHip, k.rightKnee, k.rightAnkle], timestampMs);
    const m = measurements[i];
    callouts.push(
      { metric: "shoulderRotationDeg", value: m.shoulderRotationDeg, unit: "deg", anchor: midpoint(k.leftShoulder, k.rightShoulder), frameIndex },
      { metric: "hipTurnDeg", value: m.hipTurnDeg, unit: "deg", anchor: midpoint(k.leftHip, k.rightHip), frameIndex },
      { metric: "kneeBendDeg", value: m.kneeBendDeg, unit: "deg", anchor: midpoint(k.leftKnee, k.rightKnee), frameIndex },
    );
    if (m.contactPointHeightCm !== null) callouts.push({
      metric: "contactPointHeightCm", value: m.contactPointHeightCm, unit: "cm", anchor: point(k.racketHead), frameIndex,
    });
    if (m.racketHeadSpeedKmh !== null) callouts.push({
      metric: "racketHeadSpeedKmh", value: m.racketHeadSpeedKmh, unit: "km/h", anchor: point(k.racketHead), frameIndex,
    });
  });
  trackingLines.push({ type: "racket_swing_path", colorRole: "primary", points: swingPath });

  const scrubberMarkers: ScrubberMarker[] = strokePhaseSchema.options.map((phase) => ({
    phase, frameIndex: phases[phase].frameIndex, timestampMs: phases[phase].timestampMs,
  }));
  const player = frames.map(({ keypoints, timestampMs, frameIndex }) => ({
    frameIndex, timestampMs, keypoints, angles: jointAngles(keypoints),
  }));
  const ideal = frames.flatMap(({ idealKeypoints, timestampMs, frameIndex }) =>
    idealKeypoints ? [{ frameIndex, timestampMs, keypoints: idealKeypoints, angles: jointAngles(idealKeypoints) }] : []);
  return {
    palette, trackingLines, callouts, scrubberMarkers,
    silhouetteComparison: { format: "filled_silhouette", player, ideal: ideal.length === player.length ? ideal : null },
  };
}

async function runClipAnalysis(
  input: ClipAnalysisInput, { poseProvider, costLedger }: ClipAnalysisDependencies,
  timeoutMs: number, signal?: AbortSignal, queueOwnsTimeout = false,
): Promise<ClipAnalysisResult> {
  const started = performance.now();
  signal?.throwIfAborted();
  const { playerContext, estimatedCostCents, model, caption, coachNote, ...clip } = clipAnalysisInputSchema.parse(input);
  const cleanCaption = caption === undefined ? undefined : sanitizeUntrustedInput(caption, "caption");
  const cleanNote = coachNote === undefined ? undefined : sanitizeUntrustedInput(coachNote, "coach_note");
  const { playerId, tier, injuries } = playerContext;
  const cap = costLedger.checkTierCap(playerId, tier, "clip_analysis", estimatedCostCents);
  if (!cap.allowed) throw new TierCapExceededError(cap.reason);

  const timeoutError = new JobTimeoutError(timeoutMs);
  const controller = new AbortController();
  const providerSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const timer = queueOwnsTimeout ? undefined
    : setTimeout(() => controller.abort(timeoutError), Math.max(0, timeoutMs - (performance.now() - started)));
  let onAbort: (() => void) | undefined;
  try {
    providerSignal.throwIfAborted();
    const aborted = new Promise<never>((_, reject) => {
      onAbort = () => reject(providerSignal.reason);
      providerSignal.addEventListener("abort", onAbort, { once: true });
    });
    const rawFrames = await Promise.race([aborted, Promise.resolve().then(() => {
      providerSignal.throwIfAborted();
      return poseProvider.extractPoseFrames({
        ...clip, playerContext, estimatedCostCents, model, caption: cleanCaption?.sanitized, coachNote: cleanNote?.sanitized,
      }, providerSignal);
    })]);
    const frames = z.array(poseFrameSchema).min(3).parse(rawFrames);
    for (const [i, frame] of frames.entries()) {
      const previous = frames[i - 1];
      if (frame.timestampMs > clip.durationMs || (previous &&
        (frame.timestampMs <= previous.timestampMs || frame.frameIndex <= previous.frameIndex))) {
        throw new Error("Pose frames must be ordered and within the clip duration");
      }
    }
    const angles = frames.map(({ keypoints }) => jointAngles(keypoints));
    const { contactIndex, ...phases } = strokeMarkers(frames, angles);
    const strokeType = clip.strokeHint ?? classifyStroke(
      phases.unit_turn.keypoints, phases.contact.keypoints, playerContext.dominantHand ?? "right",
    );
    const swingPath = frames.map(({ timestampMs, keypoints }) => ({ ...point(keypoints.racketHead), timestampMs }));
    const measurements = frames.map((_, i) => frameMetrics(frames, angles[i], i, contactIndex));
    const metrics = { ...measurements[contactIndex], swingPath };
    const hud = buildHud(frames, measurements, swingPath, phases);

    const flaggedInjection = !!(cleanCaption?.flaggedInjection || cleanNote?.flaggedInjection);
    const concern = detectMedicalOrInjuryConcern(`${cleanCaption?.sanitized ?? ""}\n${cleanNote?.sanitized ?? ""}`, injuries);
    const removedConcern = detectMedicalOrInjuryConcern([
      cleanCaption?.flaggedInjection ? caption : "", cleanNote?.flaggedInjection ? coachNote : "",
    ].join("\n").normalize("NFKC").replace(/\p{Cf}/gu, ""));
    const cue = strokeType === "volley"
      ? "Check that the racket stays in front through contact."
      : strokeType === "serve" || strokeType === "overhead"
        ? "Use the contact marker to check your reach and balance, then watch how you land."
        : "Check whether your shoulders start turning before the racket moves forward.";
    const { text: feedback } = enforceOutputSafety(
      `Review your ${strokeType}. ${cue}`,
      {
        hasInjuryContext: concern.hasInjuryContext || removedConcern.hasInjuryContext,
        requestsMedicalAdvice: concern.requestsMedicalAdvice || removedConcern.requestsMedicalAdvice,
      },
    );
    providerSignal.throwIfAborted();
    const processingMs = performance.now() - started;
    if (processingMs >= timeoutMs) {
      controller.abort(timeoutError);
      throw timeoutError;
    }
    costLedger.logCall({
      callId: crypto.randomUUID(), playerId, tier, feature: "clip_analysis", model,
      inputTokens: 0, outputTokens: 0, costCents: estimatedCostCents, timestampIso: new Date().toISOString(),
    });
    return {
      clipId: clip.clipId, strokeType, metrics, hud, feedback, provider: poseProvider.name, processingMs,
      safety: { flaggedInjection, requiresProfessionalReferral: concern.requiresProfessionalReferral || removedConcern.requiresProfessionalReferral },
    };
  } finally {
    clearTimeout(timer);
    if (onAbort) providerSignal.removeEventListener("abort", onAbort);
  }
}

export function analyzeClip(
  input: ClipAnalysisInput, deps: ClipAnalysisDependencies, signal?: AbortSignal,
): Promise<ClipAnalysisResult> {
  return runClipAnalysis(input, deps, CLIP_DEADLINE_MS, signal);
}

export function enqueueClipAnalysis(
  queue: InMemoryJobQueue, input: ClipAnalysisInput, deps: ClipAnalysisDependencies,
  { timeoutMs = CLIP_DEADLINE_MS }: { timeoutMs?: number } = {},
): string {
  const boundedTimeoutMs = Math.min(timeoutMs, CLIP_DEADLINE_MS);
  return queue.enqueue("clip_analysis", input, (payload, signal) => runClipAnalysis(payload, deps, boundedTimeoutMs, signal, true), {
    timeoutMs: boundedTimeoutMs,
  });
}
