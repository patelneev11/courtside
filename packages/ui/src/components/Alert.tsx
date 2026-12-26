import type { ReactNode } from "react";

type AlertProps = {
  children: ReactNode;
  variant?: "error" | "success" | "info";
};

export function Alert({ children, variant = "info" }: AlertProps) {
  return <div className={`cs-alert cs-alert--${variant}`} role={variant === "error" ? "alert" : "status"}>{children}</div>;
}
