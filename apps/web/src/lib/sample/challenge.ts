import "server-only";

// TODO(backend): Strava OAuth + activity sync, community milestones.

export interface Milestone {
  id: string;
  label: string;
  period: "week" | "month";
  unit: "min" | "mi" | "kcal";
  current: number;
  goal: number;
}

export interface Activity {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  miles: number;
  kcal: number;
}

export interface StravaChallenge {
  connected: boolean;
  milestones: Milestone[];
  recent: Activity[];
  communityRank: number;
  communitySize: number;
}

export async function getStravaChallenge(_playerId: string): Promise<StravaChallenge> {
  return {
    connected: true,
    milestones: [
      { id: "w-court", label: "Court time this week", period: "week", unit: "min", current: 185, goal: 300 },
      { id: "w-dist", label: "Distance this week", period: "week", unit: "mi", current: 6.4, goal: 10 },
      { id: "m-kcal", label: "Calories this month", period: "month", unit: "kcal", current: 8150, goal: 12000 },
    ],
    recent: [
      { id: "a1", title: "Singles match", date: "2026-12-20", minutes: 95, miles: 2.6, kcal: 780 },
      { id: "a2", title: "Drill session", date: "2026-12-18", minutes: 60, miles: 1.9, kcal: 520 },
      { id: "a3", title: "Hitting practice", date: "2026-12-16", minutes: 30, miles: 1.9, kcal: 260 },
    ],
    communityRank: 14,
    communitySize: 212,
  };
}

// TODO(backend): AI Matchmaking: similar UTR, distance, overlapping open court time.

export interface MatchSuggestion {
  id: string;
  name: string;
  utr: number;
  miles: number;
  plays: string; // e.g. "Right-handed · two-handed backhand"
  openTimes: string[]; // display strings
  reason: string;
}

export async function getMatchSuggestions(_playerId: string): Promise<MatchSuggestion[]> {
  return [
    { id: "p1", name: "Maya Chen", utr: 6.4, miles: 2.1, plays: "Right-handed · two-handed backhand", openTimes: ["Sat 9:00 AM", "Sun 4:00 PM"], reason: "Similar UTR, both free Saturday morning" },
    { id: "p2", name: "Daniel Okafor", utr: 6.1, miles: 3.8, plays: "Left-handed · one-handed backhand", openTimes: ["Wed 6:30 PM"], reason: "Lefty practice before your ladder match" },
    { id: "p3", name: "Priya Shah", utr: 6.7, miles: 5.0, plays: "Right-handed · two-handed backhand", openTimes: ["Thu 7:00 PM", "Sat 11:00 AM"], reason: "A step up: good for pushing your level" },
  ];
}

// TODO(backend): ladders, verified score reporting, ranking moves.

export interface LadderRow {
  rank: number;
  playerId: string;
  name: string;
  utr: number;
  wins: number;
  losses: number;
  move: number; // + up, - down since last week
  isYou?: boolean;
}

export interface Ladder {
  id: string;
  name: string;
  scope: "city" | "club";
  rows: LadderRow[];
}

export interface ReportedMatch {
  id: string;
  opponent: string;
  score: string; // "6-4, 3-6, 10-7"
  date: string;
  won: boolean;
  status: "awaiting-opponent" | "verified" | "disputed";
}

export async function getLadders(playerId: string): Promise<Ladder[]> {
  const names = ["Chris Novak", "Maya Chen", "Sam Patel", "Priya Shah", "Leo Martins", "Daniel Okafor", "Ana Ruiz", "Tom Becker", "Jin Park"];
  const city: LadderRow[] = names.map((name, i) => ({
    rank: i + 1,
    playerId: `p${i}`,
    name,
    utr: Math.round((7.4 - i * 0.18) * 100) / 100,
    wins: 14 - i,
    losses: 3 + Math.floor(i / 2),
    move: [0, 2, -1, 1, 0, -2, 3, 0, -1][i],
  }));
  city.splice(5, 0, { rank: 6, playerId, name: "You", utr: 6.25, wins: 9, losses: 5, move: 2, isYou: true });
  city.forEach((r, i) => (r.rank = i + 1));
  return [
    { id: "arlington", name: "Arlington Heights", scope: "city", rows: city },
    {
      id: "forest-view",
      name: "Forest View Racquet Club",
      scope: "club",
      rows: city.slice(2, 8).map((r, i) => ({ ...r, rank: i + 1 })),
    },
  ];
}

export async function getReportedMatches(_playerId: string): Promise<ReportedMatch[]> {
  return [
    { id: "m1", opponent: "Leo Martins", score: "6-4, 7-5", date: "2026-12-19", won: true, status: "verified" },
    { id: "m2", opponent: "Ana Ruiz", score: "4-6, 6-3, 10-8", date: "2026-12-20", won: true, status: "awaiting-opponent" },
    { id: "m3", opponent: "Maya Chen", score: "3-6, 2-6", date: "2026-12-12", won: false, status: "verified" },
  ];
}
