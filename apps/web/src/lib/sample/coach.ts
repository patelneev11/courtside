// TODO(backend): 1-1 video review queue (Cloudflare Stream clips, monthly tier cap).

export interface PendingReview {
  id: string;
  student: string;
  title: string;
  submittedAt: string; // display string
}

export async function getVideoReviews(_coachId: string): Promise<{ usedThisMonth: number; pending: PendingReview[] }> {
  return {
    usedThisMonth: 3,
    pending: [
      { id: "v1", student: "Maya C.", title: "Second serve, deuce side", submittedAt: "2h ago" },
      { id: "v2", student: "Daniel O.", title: "Backhand on fast balls", submittedAt: "Yesterday" },
    ],
  };
}
