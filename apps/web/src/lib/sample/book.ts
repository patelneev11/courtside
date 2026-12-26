import "server-only";

// TODO(backend): partner club APIs (CourtReserve, PlayByPoint, ...) or the club admin portal.

export interface CourtSlot {
  time: string; // "HH:MM" club local time
  priceCents: number;
  peak: boolean;
  open: boolean;
}

export interface Club {
  id: string;
  name: string;
  address: string;
  miles: number;
  indoor: boolean;
  surface: "hard" | "clay" | "indoor";
  courts: number;
  system: string; // "CourtReserve", "PlayByPoint", "Courtside portal"
  slots: CourtSlot[];
}

export async function getClubs(_playerId: string, _date: string): Promise<Club[]> {
  const day = (prices: [number, number], closed: string[] = []): CourtSlot[] =>
    ["07:00", "08:00", "09:00", "10:00", "12:00", "16:00", "17:00", "18:00", "19:00", "20:00"].map((time) => {
      const peak = time >= "17:00" || time <= "08:00";
      return { time, peak, priceCents: peak ? prices[1] : prices[0], open: !closed.includes(time) };
    });
  return [
    { id: "c1", name: "Forest View Racquet Club", address: "2300 W Euclid Ave, Arlington Heights", miles: 1.8, indoor: true, surface: "indoor", courts: 8, system: "CourtReserve", slots: day([3600, 4800], ["08:00", "18:00", "19:00"]) },
    { id: "c2", name: "Recreation Park Courts", address: "500 E Miner St, Arlington Heights", miles: 0.9, indoor: false, surface: "hard", courts: 6, system: "Courtside portal", slots: day([1000, 1500], ["17:00"]) },
    { id: "c3", name: "Buffalo Grove Racquet Club", address: "1050 W Dundee Rd, Buffalo Grove", miles: 4.6, indoor: true, surface: "indoor", courts: 10, system: "PlayByPoint", slots: day([4000, 5200], ["07:00", "16:00", "20:00"]) },
  ];
}

export type PublicClub = Pick<Club, "id" | "name" | "address" | "indoor" | "surface" | "courts">;

export async function getPublicClub(clubId: string): Promise<PublicClub | null> {
  const club = (await getClubs("", "")).find((c) => c.id === clubId);
  if (!club) return null;
  const { id, name, address, indoor, surface, courts } = club;
  return { id, name, address, indoor, surface, courts };
}

// TODO(backend): index public USTA listings + club-run events; registration happens on playtennis.usta.com.

export interface Tournament {
  id: string;
  name: string;
  organizer: "USTA" | "Club";
  location: string;
  miles: number;
  startDate: string;
  endDate: string;
  entryDeadline: string;
  divisions: string[];
  level: string; // "Level 7", "Club"
  registerUrl: string; // deep link to playtennis.usta.com or the club
}

export async function getTournaments(_playerId: string): Promise<Tournament[]> {
  return [
    { id: "t1", name: "Winter Indoor Open", organizer: "USTA", location: "Buffalo Grove Racquet Club", miles: 4.6, startDate: "2027-01-16", endDate: "2027-01-18", entryDeadline: "2027-01-09", divisions: ["Men's Open Singles", "Men's 4.0 Singles"], level: "Level 7", registerUrl: "https://playtennis.usta.com/" },
    { id: "t2", name: "Northwest Suburban Championships", organizer: "USTA", location: "Forest View Racquet Club", miles: 1.8, startDate: "2027-02-06", endDate: "2027-02-08", entryDeadline: "2027-01-30", divisions: ["Men's 4.0 Singles", "Mixed 8.0 Doubles"], level: "Level 6", registerUrl: "https://playtennis.usta.com/" },
    { id: "t3", name: "Rec Park New Year Ladder Kickoff", organizer: "Club", location: "Recreation Park Courts", miles: 0.9, startDate: "2027-01-03", endDate: "2027-01-03", entryDeadline: "2027-01-01", divisions: ["Open Singles"], level: "Club", registerUrl: "https://example.com/" },
  ];
}

// TODO(backend): Awin product feeds (Midwest Racquet Sports, Tennis-Point), then brands + Amazon Associates.

export type GearCategory = "rackets" | "strings" | "shoes" | "accessories";

export interface GearOffer {
  retailer: string;
  priceCents: number;
  url: string; // affiliate link
  inStock: boolean;
}

export interface GearItem {
  id: string;
  name: string;
  brand: string;
  category: GearCategory;
  specs: { label: string; value: string }[];
  offers: GearOffer[];
  matchScore: number | null; // 0–100 from AI gear matching, null if not scored
  matchReason: string | null;
}

export async function getGear(_playerId: string, category: GearCategory): Promise<GearItem[]> {
  const all: GearItem[] = [
    { id: "g1", name: "Pure Aero 98", brand: "Babolat", category: "rackets", specs: [{ label: "Head", value: "98 sq in" }, { label: "Weight", value: "305 g" }, { label: "Balance", value: "4 pts HL" }, { label: "Pattern", value: "16x20" }], offers: [{ retailer: "Midwest Racquet Sports", priceCents: 27900, url: "#", inStock: true }, { retailer: "Tennis-Point", priceCents: 26499, url: "#", inStock: true }], matchScore: 92, matchReason: "Spin-friendly and stable for an aggressive baseliner with a two-handed backhand." },
    { id: "g2", name: "Blade 98 v9", brand: "Wilson", category: "rackets", specs: [{ label: "Head", value: "98 sq in" }, { label: "Weight", value: "305 g" }, { label: "Balance", value: "7 pts HL" }, { label: "Pattern", value: "16x19" }], offers: [{ retailer: "Midwest Racquet Sports", priceCents: 26900, url: "#", inStock: true }, { retailer: "Tennis-Point", priceCents: 25999, url: "#", inStock: false }], matchScore: 84, matchReason: "More control and feel; a little less free power." },
    { id: "g3", name: "Speed MP 2026", brand: "Head", category: "rackets", specs: [{ label: "Head", value: "100 sq in" }, { label: "Weight", value: "300 g" }, { label: "Balance", value: "4 pts HL" }, { label: "Pattern", value: "16x19" }], offers: [{ retailer: "Tennis-Point", priceCents: 24999, url: "#", inStock: true }], matchScore: 78, matchReason: "Easier to swing; good if your arm gets tired in long matches." },
    { id: "g4", name: "RPM Blast 17", brand: "Babolat", category: "strings", specs: [{ label: "Type", value: "Polyester" }, { label: "Gauge", value: "1.25 mm" }], offers: [{ retailer: "Midwest Racquet Sports", priceCents: 1699, url: "#", inStock: true }, { retailer: "Amazon", priceCents: 1599, url: "#", inStock: true }], matchScore: 88, matchReason: "Matches your current setup; keeps spin high." },
    { id: "g5", name: "Gel-Resolution 9", brand: "Asics", category: "shoes", specs: [{ label: "Court", value: "All court" }, { label: "Drop", value: "9 mm" }], offers: [{ retailer: "Tennis-Point", priceCents: 15999, url: "#", inStock: true }], matchScore: null, matchReason: null },
    { id: "g6", name: "Pro Overgrip 3-pack", brand: "Wilson", category: "accessories", specs: [{ label: "Feel", value: "Tacky" }], offers: [{ retailer: "Amazon", priceCents: 799, url: "#", inStock: true }], matchScore: null, matchReason: null },
  ];
  return all.filter((g) => g.category === category);
}
