import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { colors } from "@courtside/shared";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Courtside — The Tennis Hub for Players & Coaches",
  description:
    "Court bookings, local coaches, AI biomechanical swing analysis, live line calling, and Strava challenges — designed in the spirit of Roland-Garros.",
};

const { day, night } = colors;
const dayVars = `--cs-background:${day.background};--cs-surface:${day.surface};--cs-primary:${day.primary};--cs-accent:${day.accent};--cs-text:${day.text};--cs-text-muted:color-mix(in srgb,${day.text} 58%,transparent);color-scheme:light`;
const nightVars = `--cs-background:${night.background};--cs-surface:${night.surface};--cs-primary:${night.primary};--cs-accent:${night.accent};--cs-text:${night.text};--cs-text-muted:${night.textMuted};color-scheme:dark`;

const themeCss = `
:root{${dayVars}}
@media (prefers-color-scheme: dark){:root:not([data-theme="day"]){${nightVars}}}
:root[data-theme="day"]{${dayVars}}
:root[data-theme="night"]{${nightVars}}
`;

const themeInitScript = `
(function(){try{var t=localStorage.getItem("courtside-theme");if(t==="day"||t==="night"){document.documentElement.dataset.theme=t;}}catch(e){}})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrainsMono.variable} h-full scroll-smooth antialiased`}
    >
      <head>
        <style>{themeCss}</style>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col font-sans selection:bg-primary/20 selection:text-ink">
        {children}
      </body>
    </html>
  );
}
