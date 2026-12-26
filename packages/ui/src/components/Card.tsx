import type { ReactNode } from "react";

type CardProps = {
  title?: string;
  subtitle?: string;
  children?: ReactNode;
};

export function Card({ title, subtitle, children }: CardProps) {
  return (
    <div className="cs-card">
      {title && <h2 className="cs-card-title">{title}</h2>}
      {subtitle && <p className="cs-card-subtitle">{subtitle}</p>}
      {children}
    </div>
  );
}
