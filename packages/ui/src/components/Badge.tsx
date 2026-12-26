import type { ReactNode } from "react";

type BadgeProps = {
  children: ReactNode;
  variant?: "accent" | "primary" | "neutral";
};

export function Badge({ children, variant = "neutral" }: BadgeProps) {
  return <span className={`cs-badge cs-badge--${variant}`}>{children}</span>;
}
