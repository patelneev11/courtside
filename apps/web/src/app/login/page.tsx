import { redirect } from "next/navigation";
import { signIn } from "@/auth";

export default function LoginPage() {
  async function sendLink(formData: FormData) {
    "use server";
    await signIn("resend", { email: String(formData.get("email") ?? ""), redirectTo: "/coach", redirect: false });
    redirect("/login/check-email");
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-accent dark:text-ink">Coach Portal</h1>
        <p className="text-muted">We’ll email you a sign-in link. No password needed.</p>
      </div>
      <form action={sendLink} className="card flex flex-col gap-4">
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="input" />
        </div>
        <button type="submit" className="btn">Email me a sign-in link</button>
      </form>
    </main>
  );
}
