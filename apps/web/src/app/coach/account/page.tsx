import { COACH_TIERS } from "@courtside/shared";
import { requireCoach } from "@/lib/dal";
import { centsToDollars } from "@/lib/forms";
import { formatUsd } from "@/lib/format";
import { stripe } from "@/lib/stripe";
import { connectStripe, openStripeDashboard } from "../actions";
import { ProfileForm } from "../profile-form";

export default async function AccountPage() {
  const { profile } = await requireCoach();
  const tier = COACH_TIERS[profile.tier];

  return (
    <div className="flex flex-col gap-6">
      <section className="card">
        <h2 className="mb-1 font-semibold text-accent dark:text-ink">Payment Hub</h2>
        <p className="mb-4 text-sm text-muted">
          {tier.name} plan ·{" "}
          {tier.commissionBps === 0
            ? "0% Courtside commission"
            : <><span className="font-mono">{tier.commissionBps / 100}%</span> Courtside commission per booked lesson or class</>}{" "}
          (plus Stripe processing fees)
        </p>
        <Payouts stripeAccountId={profile.stripeAccountId} />
      </section>

      <section className="card">
        <h2 className="mb-6 font-semibold text-accent dark:text-ink">Personal bio</h2>
        <ProfileForm
          submitLabel="Save profile"
          profile={{
            displayName: profile.displayName,
            city: profile.city,
            timezone: profile.timezone,
            bio: profile.bio,
            playingBackground: profile.playingBackground,
            hourlyRateCents: profile.hourlyRateCents,
            hourlyRate: centsToDollars(profile.hourlyRateCents),
            certifications: profile.certifications,
          }}
        />
      </section>
    </div>
  );
}

async function Payouts({ stripeAccountId }: { stripeAccountId: string | null }) {
  if (!stripe) {
    return <p className="text-sm text-muted">Payouts aren’t configured yet (STRIPE_SECRET_KEY is missing).</p>;
  }

  if (!stripeAccountId) {
    return (
      <form action={connectStripe}>
        <p className="mb-3">Connect a bank account through Stripe to get paid for lessons and classes.</p>
        <button type="submit" className="btn">Set up payouts</button>
      </form>
    );
  }

  // A Stripe failure (deleted account, test account under live keys, outage) must not take
  // down the whole page, because the bio editor lives here too.
  let account;
  try {
    account = await stripe.accounts.retrieve(stripeAccountId);
  } catch {
    return (
      <form action={connectStripe}>
        <p className="mb-3">We couldn’t reach your Stripe account. Reconnect to keep getting paid.</p>
        <button type="submit" className="btn">Reconnect payouts</button>
      </form>
    );
  }
  if (!account.details_submitted || !account.payouts_enabled) {
    return (
      <form action={connectStripe}>
        <p className="mb-3">Your Stripe setup isn’t finished yet.</p>
        <button type="submit" className="btn">Finish payout setup</button>
      </form>
    );
  }

  const [balance, payouts] = await Promise.all([
    stripe.balance.retrieve({}, { stripeAccount: stripeAccountId }),
    stripe.payouts.list({ limit: 5 }, { stripeAccount: stripeAccountId }).then((r) => r.data.filter((p) => p.currency === "usd")),
  ]);
  const usd = (list: { amount: number; currency: string }[]) =>
    list.filter((b) => b.currency === "usd").reduce((sum, b) => sum + b.amount, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-bg p-4">
          <p className="text-sm text-muted">Available</p>
          <p className="font-mono text-2xl">{formatUsd(usd(balance.available))}</p>
        </div>
        <div className="rounded-xl bg-bg p-4">
          <p className="text-sm text-muted">Pending</p>
          <p className="font-mono text-2xl">{formatUsd(usd(balance.pending))}</p>
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-sm font-medium">Recent payouts</h3>
        {payouts.length === 0 ? (
          <p className="text-sm text-muted">No payouts yet. Stripe pays out automatically once you have earnings.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {payouts.map((p) => (
              <li key={p.id} className="flex justify-between">
                <span>{new Date(p.arrival_date * 1000).toLocaleDateString("en-US", { timeZone: "UTC" })}</span>
                <span className="font-mono">{formatUsd(p.amount)} · {p.status}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <form action={openStripeDashboard}>
        <button type="submit" className="btn-quiet">Open Stripe dashboard</button>
      </form>
    </div>
  );
}
