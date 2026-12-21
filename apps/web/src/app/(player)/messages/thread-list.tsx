import Link from "next/link";
import type { ChatThread } from "@/lib/sample/people";

export function ThreadList({ threads, current }: { threads: ChatThread[]; current?: string }) {
  return (
    <ul className="-mx-3 flex flex-col">
      {threads.map((t) => (
        <li key={t.id}>
          <Link href={`/messages/${t.id}`} aria-current={t.id === current ? "page" : undefined} className={`row-link items-start ${t.id === current ? "bg-surface" : ""}`}>
            <span className="flex min-w-0 gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-white">
                {t.coachName.split(" ").map((w) => w[0]).join("")}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium">{t.coachName}</span>
                <span className="block text-xs text-muted">{t.context}</span>
                <span className="block truncate text-sm text-muted">{t.lastMessage}</span>
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-xs text-muted">{t.lastAt}</span>
              {t.unread > 0 && <span className="badge bg-primary">{t.unread}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
