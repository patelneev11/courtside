import "server-only";

// TODO(backend): in-app chat with booked coaches, class feedback, homework.

export interface ChatThread {
  id: string;
  coachId: string;
  coachName: string;
  context: string; // "1-on-1 lessons" or the class name
  lastMessage: string;
  lastAt: string; // display string
  unread: number;
}

export interface ChatMessage {
  id: string;
  from: "me" | "coach";
  text: string;
  at: string; // display string
}

export interface PinnedImprovement {
  id: string;
  text: string;
  fromCoach: string;
  pinnedOn: string;
}

export interface Homework {
  id: string;
  title: string;
  kind: "drill" | "workout" | "homework";
  due: string; // display string
  done: boolean;
}

export async function getThreads(_playerId: string): Promise<ChatThread[]> {
  return [
    { id: "th1", coachId: "c1", coachName: "Jordan Vega", context: "1-on-1 lessons", lastMessage: "Great session. Keep the unit turn early on the backhand.", lastAt: "2h ago", unread: 1 },
    { id: "th2", coachId: "c2", coachName: "Rachel Kim", context: "Tuesday Cardio Tennis", lastMessage: "Courts are wet, we’re moving indoors tonight.", lastAt: "Yesterday", unread: 0 },
  ];
}

export async function getThread(_playerId: string, threadId: string): Promise<{ thread: ChatThread; messages: ChatMessage[]; summary: string[]; pinned: PinnedImprovement[]; homework: Homework[] } | null> {
  const thread = (await getThreads(_playerId)).find((t) => t.id === threadId);
  if (!thread) return null;
  return {
    thread,
    messages: [
      { id: "m1", from: "me", text: "Thanks for today! My backhand still floats when the ball comes in fast.", at: "Sat 5:40 PM" },
      { id: "m2", from: "coach", text: "That’s the late unit turn we saw. Turn your shoulders as soon as you read backhand, before the bounce.", at: "Sat 6:02 PM" },
      { id: "m3", from: "coach", text: "I added a shadow-swing drill for this week. 3 sets of 15.", at: "Sat 6:03 PM" },
      { id: "m4", from: "coach", text: "Great session. Keep the unit turn early on the backhand.", at: "2h ago" },
    ],
    summary: ["Backhand floats on fast balls: turn shoulders before the bounce", "Split-step timing is good; keep it", "Practice the shadow-swing drill 3x this week"],
    pinned: [{ id: "pi1", text: "Early unit turn on the backhand", fromCoach: thread.coachName, pinnedOn: "Dec 20" }],
    homework: [
      { id: "h1", title: "Backhand shadow swings, 3 x 15", kind: "drill", due: "Fri", done: false },
      { id: "h2", title: "Split-step ladder footwork", kind: "workout", due: "Sun", done: true },
    ],
  };
}

// TODO(backend): verified student reviews (only players with a paid, past booking).

export interface CoachReview {
  id: string;
  author: string;
  rating: 1 | 2 | 3 | 4 | 5;
  text: string;
  date: string;
  verified: boolean;
}

export async function getCoachReviews(_coachId: string): Promise<{ average: number; count: number; reviews: CoachReview[]; canReview: boolean }> {
  const reviews: CoachReview[] = [
    { id: "r1", author: "Maya C.", rating: 5, text: "Fixed my serve toss in one lesson. Clear, patient, and the drills actually stuck.", date: "Dec 12", verified: true },
    { id: "r2", author: "Daniel O.", rating: 5, text: "Great footwork focus. Sessions are intense but fun.", date: "Nov 30", verified: true },
    { id: "r3", author: "Ana R.", rating: 4, text: "Really good technical eye. Booking times fill up fast.", date: "Nov 18", verified: true },
  ];
  return { average: 4.7, count: 23, reviews, canReview: true };
}

// TODO(backend): Connected Apps & Hardware (Strava OAuth, HealthKit, Whoop, Oura, calendars), notification settings (OneSignal/Twilio).

export interface Connection {
  id: "strava" | "apple-watch" | "whoop" | "oura" | "apple-calendar" | "google-calendar";
  name: string;
  description: string;
  connected: boolean;
  detail: string | null; // "Synced 8:12 AM"
}

export interface NotificationSetting {
  id: string;
  label: string;
  push: boolean;
  sms: boolean;
}

export async function getConnections(_playerId: string): Promise<{ apps: Connection[]; notifications: NotificationSetting[]; phone: string | null }> {
  return {
    apps: [
      { id: "strava", name: "Strava", description: "Logs court time, distance and calories for Challenges.", connected: true, detail: "Synced today" },
      { id: "apple-watch", name: "Apple Watch", description: "Line calls on your wrist, heart rate, match score.", connected: false, detail: null },
      { id: "whoop", name: "Whoop", description: "Recovery and heart rate in Analytics.", connected: false, detail: null },
      { id: "oura", name: "Oura", description: "Sleep and recovery changes in Analytics.", connected: false, detail: null },
      { id: "apple-calendar", name: "Apple Calendar", description: "Lessons and court bookings in your calendar.", connected: false, detail: null },
      { id: "google-calendar", name: "Google Calendar", description: "Lessons and court bookings in your calendar.", connected: false, detail: null },
    ],
    notifications: [
      { id: "weather", label: "Weather & court alerts", push: true, sms: false },
      { id: "reminders", label: "Lesson & class reminders", push: true, sms: true },
      { id: "coach", label: "Messages from coaches", push: true, sms: false },
      { id: "challenge", label: "Challenge & ladder updates", push: false, sms: false },
    ],
    phone: "+1 (847) 555-0142",
  };
}

// TODO(backend): Twilio number for the AI Coach, SMS usage, MMS clip reviews.

export interface ClipReview {
  id: string;
  receivedAt: string;
  title: string;
  feedback: string;
}

export async function getTextCoach(_playerId: string): Promise<{ number: string; smsUsed: number; clips: ClipReview[] }> {
  return {
    number: "+1 (312) 555-0199",
    smsUsed: 7,
    clips: [
      { id: "cl1", receivedAt: "Dec 19", title: "Second serve, deuce side", feedback: "Toss drifts left; keep it over your hitting shoulder for more kick." },
      { id: "cl2", receivedAt: "Dec 14", title: "Forehand approach", feedback: "Good low-to-high path. Close in behind it; you stayed at the service line." },
    ],
  };
}
