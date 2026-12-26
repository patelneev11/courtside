import { Building2, MapPin, Sun } from "lucide-react";
import { PLAYER_TIERS, addDays, todayIn } from "@courtside/shared";
import { requirePlayer } from "@/lib/dal";
import { getClubs } from "@/lib/sample/book";
import { formatDate, formatTime, formatUsd } from "@/lib/format";
import { Empty, PageHeader, SampleTag, SubNav } from "@/components/ui";
import { StubForm } from "@/components/stub-form";
import { bookCourt } from "../../todo-actions";
import { BOOK_SECTIONS } from "../nav";

export default async function CourtsPage({ searchParams }: PageProps<"/book/courts">) {
  const { profile } = await requirePlayer();
  const today = todayIn(profile.timezone);
  const { date: picked } = await searchParams;
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const date = typeof picked === "string" && dates.includes(picked) ? picked : today;
  const clubs = await getClubs(profile.userId, date);
  const priority = PLAYER_TIERS[profile.tier].priorityAccess;

  return (
    <>
      <PageHeader eyebrow="Book" title="Courts"><SampleTag /></PageHeader>
      <SubNav items={BOOK_SECTIONS} current="/book/courts" />
      <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
        {dates.map((d) => (
          <a key={d} href={`/book/courts?date=${d}`} aria-current={d === date ? "page" : undefined} className="chip shrink-0">{formatDate(d)}</a>
        ))}
      </div>
      {!priority && (
        <p className="mb-4 text-sm text-muted">Peak-hour courts open to Grand Slam members first.</p>
      )}
      {clubs.length === 0 ? (
        <Empty>No partner courts near you yet.</Empty>
      ) : (
        <div className="flex flex-col gap-4">
          {clubs.map((c) => (
            <section key={c.id} className="panel">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  {c.indoor ? <Building2 size={20} strokeWidth={1.5} className="mt-0.5 text-accent dark:text-primary" aria-hidden /> : <Sun size={20} strokeWidth={1.5} className="mt-0.5 text-accent dark:text-primary" aria-hidden />}
                  <div>
                    <h2 className="font-semibold">{c.name}</h2>
                    <p className="flex items-center gap-1 text-sm text-muted"><MapPin size={12} strokeWidth={1.5} aria-hidden />{c.address} · <span className="font-mono">{c.miles} mi</span></p>
                  </div>
                </div>
                <p className="text-xs text-muted">{c.indoor ? "Indoor" : "Outdoor"} · {c.surface} · {c.courts} courts · via {c.system}</p>
              </div>
              <StubForm action={bookCourt} className="flex flex-col gap-3">
                <input type="hidden" name="clubId" value={c.id} />
                <input type="hidden" name="date" value={date} />
                <div className="flex flex-wrap gap-2">
                  {c.slots.map((s) => (
                    <label key={s.time} className={`chip ${s.open ? "cursor-pointer" : "pointer-events-none opacity-40 line-through"}`}>
                      <input type="radio" name="time" value={s.time} disabled={!s.open} required className="sr-only" />
                      <span className="font-mono">{formatTime(s.time)}</span>
                      <span className="text-xs opacity-80">{formatUsd(s.priceCents)}{s.peak ? " · peak" : ""}</span>
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="split" className="size-4 accent-[var(--cs-primary)]" />
                    Split the cost with partners (send pay links)
                  </label>
                  <button type="submit" className="btn ml-auto">Book court</button>
                </div>
              </StubForm>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
