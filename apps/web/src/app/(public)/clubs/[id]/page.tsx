import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MapPin } from "lucide-react";
import { getPublicClub } from "@/lib/sample/book";
import { Locked, Panel } from "@/components/ui";

const SURFACES = { hard: "Hard", clay: "Clay", indoor: "Indoor" };

export async function generateMetadata({ params }: PageProps<"/clubs/[id]">): Promise<Metadata> {
  const { id } = await params;
  const club = await getPublicClub(id);
  if (!club) return { title: "Club not found · Courtside" };
  return {
    title: `${club.name} · Courtside`,
    description: `${club.courts} ${club.indoor ? "indoor" : "outdoor"} tennis courts at ${club.address}.`,
    // Sample clubs must not show up in search results.
    robots: { index: false },
  };
}

export default async function PublicClubPage({ params }: PageProps<"/clubs/[id]">) {
  const { id } = await params;
  const club = await getPublicClub(id);
  if (!club) notFound();

  return (
    <div className="flex flex-col gap-4">
      <section className="panel">
        <h1 className="text-2xl font-semibold tracking-tight">{club.name}</h1>
        <p className="mt-1 flex items-center gap-1 text-sm text-muted"><MapPin size={14} strokeWidth={1.5} className="shrink-0" aria-hidden /> {club.address}</p>
      </section>

      <Panel title="Courts" sample>
        <dl className="grid grid-cols-3 gap-3">
          {[
            ["Courts", String(club.courts)],
            ["Setting", club.indoor ? "Indoor" : "Outdoor"],
            ["Surface", SURFACES[club.surface]],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-surface p-4">
              <dt className="eyebrow">{label}</dt>
              <dd className="mt-1 font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <Panel title="Book a court">
        <Locked href="/login?next=/book/courts" cta="Sign in to book">
          Booking a court needs a Courtside account. Every plan can book, including the free one.
        </Locked>
      </Panel>
    </div>
  );
}
