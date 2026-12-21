import { BadgeCheck, Star } from "lucide-react";
import { getCoachReviews } from "@/lib/sample/people";
import { Panel } from "@/components/ui";
import { StubForm } from "@/components/stub-form";
import { submitReview } from "../../../todo-actions";

function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex text-primary" aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={14} strokeWidth={1.5} className={i <= Math.round(rating) ? "fill-current" : ""} aria-hidden />
      ))}
    </span>
  );
}

export async function CoachReviews({ coachId }: { coachId: string }) {
  const { average, count, reviews, canReview } = await getCoachReviews(coachId);
  return (
    <Panel title="Reviews" sample>
      <div className="mb-4 flex items-center gap-3">
        <p className="metric">{average.toFixed(1)}</p>
        <div>
          <Stars rating={average} />
          <p className="text-sm text-muted">{count} verified reviews</p>
        </div>
      </div>
      <ul className="flex flex-col gap-4">
        {reviews.map((r) => (
          <li key={r.id} className="border-t border-ink/10 pt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                {r.author}
                {r.verified && <BadgeCheck size={14} strokeWidth={1.5} className="text-accent dark:text-primary" aria-label="Verified student" />}
              </p>
              <span className="text-xs text-muted">{r.date}</span>
            </div>
            <Stars rating={r.rating} />
            <p className="mt-1 text-sm">{r.text}</p>
          </li>
        ))}
      </ul>
      {canReview && (
        <StubForm action={submitReview} className="mt-4 flex flex-col gap-3 border-t border-ink/10 pt-4">
          <input type="hidden" name="coachId" value={coachId} />
          <fieldset>
            <legend className="label">Your rating</legend>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="chip cursor-pointer">
                  <input type="radio" name="rating" value={n} required className="sr-only" />
                  <span className="font-mono">{n}</span> <Star size={12} strokeWidth={1.5} aria-hidden />
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor="review" className="sr-only">Your review</label>
          <textarea id="review" name="text" rows={3} maxLength={1000} required placeholder="How was your lesson?" className="input" />
          <button type="submit" className="btn-quiet self-start">Post review</button>
        </StubForm>
      )}
    </Panel>
  );
}
