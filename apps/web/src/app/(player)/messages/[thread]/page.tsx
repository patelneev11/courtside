import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle, Pin } from "lucide-react";
import { requirePlayer } from "@/lib/dal";
import { getThread, getThreads } from "@/lib/sample/people";
import { Empty, Panel, SampleTag } from "@/components/ui";
import { StubForm } from "@/components/stub-form";
import { sendCoachMessage } from "../../todo-actions";
import { ThreadList } from "../thread-list";

export default async function ThreadPage({ params }: PageProps<"/messages/[thread]">) {
  const { profile } = await requirePlayer();
  const { thread: id } = await params;
  const [data, threads] = await Promise.all([getThread(profile.userId, id), getThreads(profile.userId)]);
  if (!data) notFound();
  const { thread, messages, summary, pinned, homework } = data;

  return (
    <>
      <Link href="/messages" className="text-sm text-muted hover:text-ink xl:hidden">← Messages</Link>
      <div className="mt-2 grid gap-4 xl:grid-cols-[16rem_1fr_18rem]">
        <Panel title="Messages" className="hidden h-fit xl:block"><ThreadList threads={threads} current={thread.id} /></Panel>

        <section className="panel flex h-[75dvh] flex-col p-0">
          <header className="flex items-center justify-between gap-2 border-b border-ink/10 px-5 py-3">
            <div>
              <h1 className="font-semibold">{thread.coachName}</h1>
              <p className="text-xs text-muted">{thread.context}</p>
            </div>
            <SampleTag />
          </header>
          <ul className="flex flex-1 flex-col gap-3 overflow-y-auto p-5">
            {messages.map((m) => (
              <li key={m.id} className={`max-w-[80%] ${m.from === "me" ? "self-end text-right" : "self-start"}`}>
                <p className={`rounded-2xl px-4 py-2.5 text-left ${m.from === "me" ? "bg-primary text-white" : "bg-surface"}`}>{m.text}</p>
                <p className="mt-1 text-[11px] text-muted">{m.at}</p>
              </li>
            ))}
          </ul>
          <StubForm action={sendCoachMessage} className="border-t border-ink/10 p-3">
            <input type="hidden" name="threadId" value={thread.id} />
            <div className="flex gap-2">
              <label htmlFor="text" className="sr-only">Message</label>
              <input id="text" name="text" required maxLength={2000} autoComplete="off" placeholder={`Message ${thread.coachName.split(" ")[0]}…`} className="input flex-1 rounded-full" />
              <button type="submit" className="btn rounded-full">Send</button>
            </div>
          </StubForm>
        </section>

        <div className="flex flex-col gap-4">
          <Panel title="Feedback summary" sample>
            {summary.length === 0 ? (
              <Empty>No feedback to summarize yet.</Empty>
            ) : (
              <ul className="flex flex-col gap-2 text-sm">
                {summary.map((s, i) => <li key={i} className="flex gap-2"><span className="text-primary">•</span>{s}</li>)}
              </ul>
            )}
            <button type="button" className="btn-quiet mt-3 w-full gap-2 text-sm"><Pin size={14} strokeWidth={1.5} aria-hidden /> Pin as things to improve</button>
          </Panel>
          <Panel title="Pinned to improve" sample>
            {pinned.length === 0 ? (
              <Empty>Nothing pinned yet.</Empty>
            ) : (
              <ul className="flex flex-col gap-2">
                {pinned.map((p) => (
                  <li key={p.id} className="flex gap-2 rounded-xl bg-surface p-3 text-sm">
                    <Pin size={14} strokeWidth={1.5} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                    <span>{p.text}<span className="block text-xs text-muted">{p.fromCoach} · {p.pinnedOn}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Homework" sample>
            {homework.length === 0 ? (
              <Empty>No homework assigned.</Empty>
            ) : (
              <ul className="flex flex-col gap-2">
                {homework.map((h) => (
                  <li key={h.id} className="flex items-start gap-2 text-sm">
                    {h.done ? <CheckCircle2 size={16} strokeWidth={1.5} className="mt-0.5 text-accent dark:text-primary" aria-hidden /> : <Circle size={16} strokeWidth={1.5} className="mt-0.5 text-muted" aria-hidden />}
                    <span><span className={h.done ? "text-muted line-through" : ""}>{h.title}</span><span className="block text-xs text-muted">{h.kind} · due {h.due}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
