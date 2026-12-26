import { ExternalLink, Sparkles } from "lucide-react";
import { requirePlayer } from "@/lib/dal";
import { getGear, type GearCategory } from "@/lib/sample/book";
import { formatUsd } from "@/lib/format";
import { Empty, PageHeader, SampleTag, SubNav } from "@/components/ui";
import { BOOK_SECTIONS } from "../nav";

const CATEGORIES: { id: GearCategory; label: string }[] = [
  { id: "rackets", label: "Rackets" },
  { id: "strings", label: "Strings" },
  { id: "shoes", label: "Shoes" },
  { id: "accessories", label: "Accessories" },
];

export default async function GearPage({ searchParams }: PageProps<"/book/gear">) {
  const { profile } = await requirePlayer();
  const { category: raw, q } = await searchParams;
  const category = CATEGORIES.find((c) => c.id === raw)?.id ?? "rackets";
  const query = typeof q === "string" ? q.trim().toLowerCase() : "";
  const items = (await getGear(profile.userId, category))
    .filter((g) => !query || `${g.brand} ${g.name}`.toLowerCase().includes(query))
    .sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1));

  return (
    <>
      <PageHeader eyebrow="Book" title="Gear & rackets"><SampleTag /></PageHeader>
      <SubNav items={BOOK_SECTIONS} current="/book/gear" />
      <form className="mb-4 flex flex-wrap gap-2" role="search">
        <input type="hidden" name="category" value={category} />
        <label htmlFor="q" className="sr-only">Search gear</label>
        <input id="q" name="q" defaultValue={query} placeholder="Search brands and models" className="input max-w-sm" />
        <button type="submit" className="btn-quiet">Search</button>
      </form>
      <div className="mb-4 flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <a key={c.id} href={`/book/gear?category=${c.id}`} aria-current={c.id === category ? "page" : undefined} className="chip">{c.label}</a>
        ))}
      </div>
      {items.length === 0 ? (
        <Empty>No gear matches your search.</Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((g) => {
            const best = Math.min(...g.offers.map((o) => o.priceCents));
            return (
              <li key={g.id} className="panel flex flex-col gap-3">
                <div>
                  <p className="eyebrow">{g.brand}</p>
                  <h2 className="font-semibold">{g.name}</h2>
                </div>
                {g.matchScore !== null && (
                  <div className="rounded-xl bg-primary/10 p-3">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-primary">
                      <Sparkles size={14} strokeWidth={1.5} aria-hidden /> <span className="font-mono">{g.matchScore}%</span> match
                    </p>
                    <p className="text-xs text-ink">{g.matchReason}</p>
                  </div>
                )}
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                  {g.specs.map((s) => (
                    <div key={s.label} className="flex justify-between gap-2"><dt className="text-muted">{s.label}</dt><dd>{s.value}</dd></div>
                  ))}
                </dl>
                <ul className="mt-auto flex flex-col gap-1.5 border-t border-ink/10 pt-3">
                  {g.offers.map((o) => (
                    <li key={o.retailer}>
                      <a href={o.url} target="_blank" rel="noreferrer sponsored" className={`row-link -mx-3 py-2 ${o.inStock ? "" : "pointer-events-none opacity-50"}`}>
                        <span className="text-sm">{o.retailer}{!o.inStock && " · out of stock"}</span>
                        <span className={`flex items-center gap-1.5 font-mono text-sm ${o.priceCents === best ? "font-semibold text-accent dark:text-primary" : ""}`}>
                          {formatUsd(o.priceCents)} <ExternalLink size={12} strokeWidth={1.5} aria-hidden />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-xs text-muted">Courtside links out to retailers and may earn a commission. Prices and stock come from retailer feeds.</p>
    </>
  );
}
