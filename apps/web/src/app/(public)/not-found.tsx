import Link from "next/link";

export default function PublicNotFound() {
  return (
    <div className="panel flex flex-col items-start gap-3">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="text-sm text-muted">This coach or club isn’t on Courtside. Check the link and try again.</p>
      <Link href="/" className="btn-quiet text-sm">Go to Courtside</Link>
    </div>
  );
}
