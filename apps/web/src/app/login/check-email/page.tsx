import { Suspense } from "react";
import Link from "next/link";
import { MailCheck } from "lucide-react";
import { BrandLink } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { BackToSignInLink } from "./back-link";

export default function CheckEmailPage() {
  return (
    <div className="court-grid flex min-h-full flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <BrandLink href="/" />
        <ThemeToggle compact />
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-16">
        <div className="card flex flex-col items-start gap-4">
          <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <MailCheck size={22} strokeWidth={1.5} aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-accent dark:text-ink">Check your email</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">
              We sent you a sign-in link. Open it on this device to continue.
            </p>
          </div>
          <Suspense
            fallback={
              <Link href="/login" className="btn-quiet text-xs">
                Back to sign in
              </Link>
            }
          >
            <BackToSignInLink />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
