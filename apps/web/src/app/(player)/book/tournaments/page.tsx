import { CalendarDays, ExternalLink, MapPin } from "lucide-react";
import { requirePlayer } from "@/lib/dal";
import { getTournaments } from "@/lib/sample/book";
import { formatDate } from "@/lib/format";
import { Empty, PageHeader, SampleTag, SubNav } from "@/components/ui";
import { BOOK_SECTIONS } from "../nav";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "USTA", label: "USTA" },
  { id: "Club", label: "Club events" },
];

export default async function TournamentsPage({ searchParams }: PageProps<"/book/tournaments">) {
  const { profile } = await requirePlayer();
  const { org } = await searchParams;
  const filter = typeof org === "string" && FILTERS.some((f) => f.id === org) ? org : "all";
  const list = (await getTournaments(profile.userId)).filter((t) => filter === "all" || t.organizer === filter);

  return (
    <>
      <PageHeader eyebrow="Book" title="Tournaments"><SampleTag /></PageHeader>
      <SubNav items={BOOK_SECTIONS} current="/book/tournaments" />
      <div className="mb-4 flex gap-2">
        {FILTERS.map((f) => (
          <a key={f.id} href={`/book/tournaments${f.id === "all" ? "" : `?org=${f.id}`}`} aria-current={f.id === filter ? "page" : undefined} className="chip">{f.label}</a>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty>No tournaments match this filter.</Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((t) => (
            <li key={t.id} className="panel flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">{t.organizer} · {t.level}</p>
                  <h2 className="font-semibold">{t.name}</h2>
                </div>
                <span className="badge shrink-0">Entry by {formatDate(t.entryDeadline)}</span>
              </div>
              <p className="flex items-center gap-2 text-sm"><CalendarDays size={16} strokeWidth={1.5} aria-hidden />{formatDate(t.startDate)}{t.endDate !== t.startDate ? ` – ${formatDate(t.endDate)}` : ""}</p>
              <p className="flex items-center gap-2 text-sm"><MapPin size={16} strokeWidth={1.5} aria-hidden />{t.location} · <span className="font-mono">{t.miles} mi</span></p>
              <div className="flex flex-wrap gap-1.5">
                {t.divisions.map((d) => <span key={d} className="rounded-full bg-surface px-2.5 py-1 text-xs">{d}</span>)}
              </div>
              <a href={t.registerUrl} target="_blank" rel="noreferrer" className="btn mt-auto gap-2">
                {t.organizer === "USTA" ? "Register on USTA" : "Register with the club"} <ExternalLink size={14} strokeWidth={1.5} aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">USTA registration and payment happen on playtennis.usta.com.</p>
    </>
  );
}
