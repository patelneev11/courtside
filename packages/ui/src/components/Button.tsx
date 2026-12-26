import type { ComponentPropsWithoutRef } from "react";

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: "primary" | "accent" | "quiet";
  loading?: boolean;
};

export function Button({
  variant = "primary",
  loading = false,
  disabled,
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`cs-button cs-button--${variant}${className ? ` ${className}` : ""}`}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
    />
  );
}
