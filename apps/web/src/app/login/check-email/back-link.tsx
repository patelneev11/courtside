"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

export function BackToSignInLink() {
  const next = useSearchParams().get("next");
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  const href = safe ? `/login?next=${encodeURIComponent(safe)}` : "/login";

  return (
    <Link href={href} className="btn-quiet text-xs">
      Back to sign in
    </Link>
  );
}
