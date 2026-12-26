import type { Metadata } from "next";
import { Suspense } from "react";
import { Alert, Badge, Button, Card, getThemeCss, Input, Metric } from "@courtside/ui";
import "@courtside/ui/styles.css";
import styles from "./preview.module.css";
import { TimeSlots } from "./time-slots";

export const metadata: Metadata = { title: "UI Foundation | Courtside" };

const swatches = [
  ["background", "Background"],
  ["surface", "Surface"],
  ["primary", "Clay"],
  ["accent", "Green"],
  ["text", "Text"],
  ["text-muted", "Secondary"],
] as const;

async function Preview({ searchParams }: Pick<PageProps<"/ui-preview">, "searchParams">) {
  const { theme: requestedTheme } = await searchParams;
  const theme = requestedTheme === "light" || requestedTheme === "dark" ? requestedTheme : undefined;

  return (
    <main data-theme={theme} className={styles.canvas}>
      <style>{getThemeCss()}</style>
      <div className={styles.layout}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>Courtside / Design system</p>
          <Badge>{theme === "dark" ? "Night Session" : theme === "light" ? "Day Session" : "System theme"}</Badge>
          <h1>UI Foundation</h1>
          <p className={styles.subtitle}>Shared tokens and core components for sign-up and booking.</p>
        </header>

        <div className={styles.columns}>
          <Card title="Session palette" subtitle="Day and Night color roles.">
            <ul className={styles.palette}>
              {swatches.map(([token, label]) => (
                <li key={token}>
                  <span aria-hidden="true" style={{ background: `var(--cs-${token})` }} />
                  {label}
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Type scale" subtitle="Inter for UI. JetBrains Mono for metrics only.">
            <div className={styles.scale}>
              <p className={styles.display}>Display / 32</p>
              <p className={styles.heading}>Heading / 24</p>
              <p className={styles.label}>Button label / 19</p>
              <p>Body / 16</p>
              <p className={styles.caption}>Caption / 14</p>
            </div>
          </Card>

          <Card title="Sign-up controls" subtitle="Text input, validation and action states.">
            <div className={styles.stack}>
              <Input label="Email address" type="email" autoComplete="email" hint="We’ll send you a sign-in link." />
              <Input label="Email address (invalid example)" type="email" defaultValue="player@" error="Enter a complete email address." />
              <div className={styles.row}>
                <Button>Continue</Button>
                <Button loading>Sending link…</Button>
                <Button disabled>Continue</Button>
                <Button variant="quiet">Cancel</Button>
              </div>
              <Alert variant="success">Link sent. Check your inbox.</Alert>
              <Alert variant="error">Link not sent. Try again.</Alert>
            </div>
          </Card>

          <Card title="Booking controls" subtitle="Availability, selection and feedback states.">
            <div className={styles.stack}>
              <div className={styles.row}>
                <Badge variant="accent">Available</Badge>
                <Badge variant="primary">Waitlist</Badge>
                <Badge>Unavailable</Badge>
              </div>
              <TimeSlots />
              <Alert>Select a time to continue.</Alert>
              <div className={styles.row}>
                <Button variant="accent">Confirm time</Button>
              </div>
              <Metric label="UTR" value="4.25" />
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}

export default function Page({ searchParams }: PageProps<"/ui-preview">) {
  return <Suspense fallback={null}><Preview searchParams={searchParams} /></Suspense>;
}
