"use client";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert" className="panel flex flex-col items-start gap-3">
      <h1 className="text-xl font-semibold">This page didn’t load</h1>
      <p className="text-sm text-muted">Something went wrong on our side. Try again.</p>
      <button type="button" onClick={() => retry()} className="btn">
        Try again
      </button>
    </div>
  );
}
