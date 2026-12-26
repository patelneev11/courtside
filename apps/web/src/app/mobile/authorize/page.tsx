import { redirect } from "next/navigation";
import { connection } from "next/server";
import { mobileAuthorizeSchema } from "@courtside/shared";
import { auth } from "@/auth";

/** The phone app opens this in the system browser to sign in with the same Auth.js account as the web. */
export default async function MobileAuthorizePage({ searchParams }: PageProps<"/mobile/authorize">) {
  const parsed = mobileAuthorizeSchema.safeParse(await searchParams);
  if (!parsed.success) {
    return (
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-2 p-6">
        <h1 className="text-2xl font-semibold">Sign-in link not valid</h1>
        <p className="text-muted">Open sign-in from the Courtside app again.</p>
      </main>
    );
  }

  await connection();
  const email = (await auth())?.user?.email;
  if (!email) redirect(`/login?next=${encodeURIComponent(`/mobile/authorize?${new URLSearchParams(parsed.data)}`)}`);

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-accent dark:text-ink">Continue to the app</h1>
        <p className="break-words text-muted">Signed in as {email}.</p>
      </div>
      <form method="post" action="/api/v1/auth/mobile/authorize" className="card flex flex-col">
        {Object.entries(parsed.data).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <button type="submit" className="btn">Continue</button>
      </form>
    </main>
  );
}
