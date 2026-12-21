import { redirect } from "next/navigation";
import { signIn } from "@/auth";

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
    redirect("/login/check-email");
  }
  async function withGoogle() {
    "use server";
    await signIn("google", { redirectTo });
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-accent dark:text-ink">{forCoach ? "Coach Portal" : "Sign in to Courtside"}</h1>
        <p className="text-muted">No password needed.</p>
      </div>
      {errorMessage && (
        <p role="alert" className="rounded-xl bg-primary/10 px-4 py-3 text-sm font-medium text-primary">{errorMessage}</p>
      )}
      <div className="card flex flex-col gap-4">
        <form action={withGoogle}>
          <button type="submit" className="btn-quiet w-full">Continue with Google</button>
        </form>
        <div className="flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-ink/15" />or<span className="h-px flex-1 bg-ink/15" /></div>
        <form action={sendLink} className="flex flex-col gap-4">
          <div>
            <label htmlFor="email" className="label">Email</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="input" />
          </div>
          <button type="submit" className="btn">Email me a sign-in link</button>
        </form>
      </div>
    </main>
  );
}
