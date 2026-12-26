"use client";

import { PageHeader, Panel } from "@/components/ui";

export default function PlayerError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div role="alert">
      <PageHeader title="Something went wrong" />
      <Panel className="max-w-xl">
        <p className="mb-3 text-sm text-muted">We couldn’t load this page.</p>
        <button type="button" onClick={retry} className="btn">Try again</button>
      </Panel>
    </div>
  );
}
