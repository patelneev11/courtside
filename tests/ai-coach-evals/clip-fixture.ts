import type { ClipAnalysisInput, PoseFrame } from "../../packages/ai-coach/src/index";

export const clipInput = {
  clipId: "fixture-clip", playerContext: { playerId: "player-1", tier: "qualis", dominantHand: "right" },
  durationMs: 300, fps: 10,
} satisfies ClipAnalysisInput;

const contactPose: PoseFrame["keypoints"] = {
  leftShoulder: { x: 0.4, y: 0.3 }, rightShoulder: { x: 0.6, y: 0.5 },
  leftHip: { x: 0.4, y: 0.6 }, rightHip: { x: 0.6, y: 0.7 },
  leftKnee: { x: 0.4, y: 0.7 }, rightKnee: { x: 0.6, y: 0.8 },
  leftAnkle: { x: 0.5, y: 0.7 }, rightAnkle: { x: 0.7, y: 0.8 },
  racketHead: { x: 0.55, y: 0.5 },
};
const idealKeypoints = {
  ...contactPose,
  leftShoulder: { x: 0.4, y: 0.4 }, rightShoulder: { x: 0.6, y: 0.4 },
};

export const clipFrames: PoseFrame[] = [
  { x: 0.85, y: 0.5 },
  contactPose.racketHead,
  { x: 0.15, y: 0.5 },
].map((racketHead, frameIndex) => ({
  frameIndex, timestampMs: frameIndex * 100, ballContact: frameIndex === 1,
  keypoints: { ...contactPose, racketHead },
  calibration: { xCmPerUnit: 200, yCmPerUnit: 200, groundY: 0.9 },
  idealKeypoints,
}));
