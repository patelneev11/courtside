import "server-only";

// TODO(backend): wearable sync (Apple Watch / HealthKit, Whoop, Oura), Strava metrics.

export interface HeartRateZone {
  zone: 1 | 2 | 3 | 4 | 5;
  label: string;
  minutes: number;
}

export interface Biometrics {
  source: string; // "Apple Watch"
  lastSync: string; // display string
  restingHr: number;
  avgMatchHr: number;
  maxHr: number;
  zones: HeartRateZone[];
  recovery: { date: string; score: number }[]; // 0–100, last 14 days
  sleep: { date: string; hours: number }[]; // last 14 days
  strava: { label: string; value: string }[];
}

export async function getBiometrics(_playerId: string): Promise<Biometrics> {
  const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(8 + i).padStart(2, "0")}`);
  return {
    source: "Apple Watch",
    lastSync: "Today, 8:12 AM",
    restingHr: 54,
    avgMatchHr: 142,
    maxHr: 181,
    zones: [
      { zone: 1, label: "Warm-up", minutes: 22 },
      { zone: 2, label: "Easy", minutes: 41 },
      { zone: 3, label: "Aerobic", minutes: 58 },
      { zone: 4, label: "Threshold", minutes: 27 },
      { zone: 5, label: "Max", minutes: 9 },
    ],
    recovery: days.map((date, i) => ({ date, score: [62, 70, 55, 48, 66, 74, 81, 77, 59, 52, 68, 72, 79, 84][i] })),
    sleep: days.map((date, i) => ({ date, hours: [7.1, 7.6, 6.2, 5.9, 7.0, 8.1, 8.4, 7.8, 6.5, 6.0, 7.2, 7.5, 7.9, 8.2][i] })),
    strava: [
      { label: "Court time (30 days)", value: "14h 20m" },
      { label: "Distance (30 days)", value: "38.6 mi" },
      { label: "Calories (30 days)", value: "11,940" },
    ],
  };
}

// TODO(backend): line-calling sessions recorded by the phone + Apple Watch.

export interface LineCall {
  id: string;
  time: string; // "0:14:32" into the session
  call: "IN" | "OUT";
  marginCm: number; // + inside the line, - outside
  challenged: boolean;
  overturned: boolean;
}

export interface LineCallingSession {
  id: string;
  date: string;
  opponent: string;
  court: string;
  score: string;
  calls: LineCall[];
}

export async function getLineCallingSessions(_playerId: string): Promise<LineCallingSession[]> {
  return [
    {
      id: "s1",
      date: "2026-12-20",
      opponent: "Leo Martins",
      court: "Recreation Park, Court 3",
      score: "6-4, 7-5",
      calls: [
        { id: "c1", time: "0:04:12", call: "OUT", marginCm: -6, challenged: false, overturned: false },
        { id: "c2", time: "0:11:47", call: "IN", marginCm: 1, challenged: true, overturned: false },
        { id: "c3", time: "0:23:05", call: "OUT", marginCm: -2, challenged: true, overturned: false },
        { id: "c4", time: "0:41:38", call: "OUT", marginCm: -14, challenged: false, overturned: false },
        { id: "c5", time: "0:58:20", call: "IN", marginCm: 3, challenged: false, overturned: false },
      ],
    },
    {
      id: "s2",
      date: "2026-12-14",
      opponent: "Maya Chen",
      court: "Forest View, Court 1",
      score: "3-6, 2-6",
      calls: [
        { id: "c6", time: "0:07:51", call: "OUT", marginCm: -4, challenged: false, overturned: false },
        { id: "c7", time: "0:19:02", call: "IN", marginCm: 0, challenged: true, overturned: false },
      ],
    },
  ];
}

// TODO(backend): Deep Playstyle Analysis from match video + line-calling data.

export const PLAYSTYLES = [
  "Aggressive Baseliner",
  "Defensive Baseliner",
  "Counterpuncher",
  "All-Court",
  "Serve and Volley",
  "Big Server",
] as const;
export type Playstyle = (typeof PLAYSTYLES)[number];

export interface PlaystyleReport {
  playstyle: Playstyle;
  matchesAnalyzed: number;
  traits: string[];
  strengths: string[];
  weaknesses: string[];
  shotMix: { shot: string; percent: number }[];
  serve: { firstInPercent: number; firstWonPercent: number; secondWonPercent: number; doubleFaultsPerSet: number };
  rallyLengths: { bucket: string; percent: number }[];
}

export async function getPlaystyleReport(_playerId: string): Promise<PlaystyleReport> {
  return {
    playstyle: "Aggressive Baseliner",
    matchesAnalyzed: 6,
    traits: ["Takes the ball early", "Dictates with the forehand", "Looks to end points in under 5 shots"],
    strengths: ["Inside-out forehand wins 64% of points it starts", "Deep returns keep servers on the back foot"],
    weaknesses: ["Backhand errors double after 6-shot rallies", "Rarely finishes at the net (4% of points)"],
    shotMix: [
      { shot: "Forehand", percent: 46 },
      { shot: "Backhand", percent: 31 },
      { shot: "Serve", percent: 14 },
      { shot: "Volley", percent: 4 },
      { shot: "Slice", percent: 5 },
    ],
    serve: { firstInPercent: 58, firstWonPercent: 71, secondWonPercent: 47, doubleFaultsPerSet: 1.8 },
    rallyLengths: [
      { bucket: "1–4 shots", percent: 61 },
      { bucket: "5–8 shots", percent: 27 },
      { bucket: "9+ shots", percent: 12 },
    ],
  };
}

// TODO(backend): clip upload (Cloudflare Stream) + pose tracking for the Jarvis HUD.

export interface SwingFrame {
  phase: "Unit turn" | "Contact" | "Follow-through";
  atSeconds: number;
  shoulderTurnDeg: number;
  hipTurnDeg: number;
  kneeBendDeg: number;
  contactHeightIn: number | null;
  racketSpeedMph: number | null;
}

export interface SwingClip {
  id: string;
  title: string;
  date: string;
  durationSeconds: number;
  frames: SwingFrame[];
  ideal: SwingFrame[]; // reference form for the side-by-side comparison, same phases
}

export async function getSwingClip(_playerId: string): Promise<SwingClip> {
  return {
    id: "clip1",
    title: "Forehand, crosscourt rally",
    date: "2026-12-20",
    durationSeconds: 2.4,
    frames: [
      { phase: "Unit turn", atSeconds: 0.4, shoulderTurnDeg: 92, hipTurnDeg: 48, kneeBendDeg: 128, contactHeightIn: null, racketSpeedMph: null },
      { phase: "Contact", atSeconds: 1.3, shoulderTurnDeg: 18, hipTurnDeg: 6, kneeBendDeg: 142, contactHeightIn: 36, racketSpeedMph: 71 },
      { phase: "Follow-through", atSeconds: 1.9, shoulderTurnDeg: -64, hipTurnDeg: -30, kneeBendDeg: 158, contactHeightIn: null, racketSpeedMph: null },
    ],
    ideal: [
      { phase: "Unit turn", atSeconds: 0.4, shoulderTurnDeg: 105, hipTurnDeg: 55, kneeBendDeg: 120, contactHeightIn: null, racketSpeedMph: null },
      { phase: "Contact", atSeconds: 1.3, shoulderTurnDeg: 10, hipTurnDeg: 0, kneeBendDeg: 135, contactHeightIn: 34, racketSpeedMph: 76 },
      { phase: "Follow-through", atSeconds: 1.9, shoulderTurnDeg: -80, hipTurnDeg: -40, kneeBendDeg: 160, contactHeightIn: null, racketSpeedMph: null },
    ],
  };
}
