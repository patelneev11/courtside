"use client";

export default function PublicError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="panel flex flex-col items-start gap-3">
      <h1 className="text-xl font-semibold">We couldn’t load this page</h1>
      <p className="text-sm text-muted">Something went wrong on our side. Please try again.</p>
      <button type="button" onClick={() => retry()} className="btn">Try again</button>
    </div>
  );
}
