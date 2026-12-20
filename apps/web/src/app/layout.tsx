import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { colors } from "@courtside/shared";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Courtside",
  description: "The hub for tennis players and coaches.",
};

const { day, night } = colors;
const themeCss = `
:root{--cs-background:${day.background};--cs-surface:${day.surface};--cs-primary:${day.primary};--cs-accent:${day.accent};--cs-text:${day.text};--cs-text-muted:color-mix(in srgb,${day.text} 60%,transparent)}
@media (prefers-color-scheme: dark){:root{--cs-background:${night.background};--cs-surface:${night.surface};--cs-primary:${night.primary};--cs-accent:${night.accent};--cs-text:${night.text};--cs-text-muted:${night.textMuted}}}
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}>
      <head>
        <style>{themeCss}</style>
      </head>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
