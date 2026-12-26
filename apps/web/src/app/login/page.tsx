import Link from "next/link";
import { redirect } from "next/navigation";
import { Mail } from "lucide-react";
import { signIn } from "@/auth";
import { BrandLink } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";

/** Only same-site paths, so the link can't bounce people to another site. */
function safeNext(next: unknown, fallback: string) {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

// Auth.js sends failed sign-ins back here with ?error=<code>.
const ERRORS: Record<string, string> = {
  OAuthAccountNotLinked: "That email already signed in another way. Use the email link instead.",
  AccessDenied: "Google didn’t allow the sign-in. If the app is in testing, add your Google account as a test user.",
  Configuration: "Sign-in isn’t set up correctly on the server. Check the terminal running the app for the details.",
  Verification: "That sign-in link has expired or was already used. Request a new one.",
  EmailSignin: "We couldn’t send the email. Check AUTH_EMAIL_FROM uses a domain verified in Resend.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const errorMessage =
    typeof error === "string" ? (ERRORS[error] ?? `Sign-in failed (${error}). Check the terminal running the app.`) : null;
  const redirectTo = safeNext(next, "/home");
  const forCoach = redirectTo.startsWith("/coach");

  async function sendLink(formData: FormData) {
    "use server";
    try {
      await signIn("resend", { email: String(formData.get("email") ?? ""), redirectTo, redirect: false });
    } catch (e) {
      console.error("[login] email sign-in failed", e);
      redirect(`/login?next=${encodeURIComponent(redirectTo)}&error=EmailSignin`);
    }
    redirect(
      redirectTo === "/home"
        ? "/login/check-email"
        : `/login/check-email?next=${encodeURIComponent(redirectTo)}`,
    );
  }
  async function withGoogle() {
    "use server";
    await signIn("google", { redirectTo });
  }

  return (
    <div className="court-grid flex min-h-full flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5 sm:px-8">
        <BrandLink href="/" />
        <ThemeToggle compact />
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-5 pb-16 pt-4">
        <div>
          <p className="eyebrow mb-2 flex items-center gap-2">
            <span className="size-1.5 rounded-full bg-primary" aria-hidden />
            {forCoach ? "Courtside for Coaches" : "Courtside for Players"}
          </p>
          <h1 className="text-3xl font-semibold tracking-[-0.03em] text-accent dark:text-ink">
            {forCoach ? "Coach Portal" : "Sign in to Courtside"}
          </h1>
          <p className="mt-1.5 text-sm text-muted">No password needed—use Google or a one-tap email link.</p>
        </div>

        {errorMessage && (
          <p role="alert" className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm font-medium text-primary">
            {errorMessage}
          </p>
        )}

        <div className="card flex flex-col gap-5 shadow-xs">
          <form action={withGoogle}>
            <button type="submit" className="btn-quiet w-full">Continue with Google</button>
          </form>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="h-px flex-1 bg-ink/12 dark:bg-accent/35" />
            or
            <span className="h-px flex-1 bg-ink/12 dark:bg-accent/35" />
          </div>
          <form action={sendLink} className="flex flex-col gap-4">
            <div>
              <label htmlFor="email" className="label">Email</label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@club.com"
                className="input"
              />
            </div>
            <button type="submit" className="btn w-full">
              <Mail size={15} strokeWidth={1.5} aria-hidden />
              Email me a sign-in link
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-muted">
          {forCoach ? (
            <>
              Looking for the Player App?{" "}
              <Link href="/login" className="font-medium text-primary hover:underline">Sign in as a player</Link>
            </>
          ) : (
            <>
              Coaching on Courtside?{" "}
              <Link href="/login?next=/coach" className="font-medium text-primary hover:underline">Coach Portal sign-in</Link>
            </>
          )}
        </p>
      </main>
    </div>
  );
}
