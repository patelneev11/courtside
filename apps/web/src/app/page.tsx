import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-3xl font-semibold text-accent dark:text-ink">Courtside</h1>
        <p className="text-muted">The hub for tennis players and coaches.</p>
      </div>
      <Link href="/home" className="btn">I’m a player</Link>
      <Link href="/coach" className="btn-quiet">Coach Portal</Link>
    </main>
  );
}
