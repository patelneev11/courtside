import type { ComponentPropsWithoutRef } from "react";

type ChipProps = Omit<ComponentPropsWithoutRef<"button">, "aria-pressed"> & {
  pressed?: boolean;
};

export function Chip({ pressed = false, type = "button", className, children, ...props }: ChipProps) {
  return (
    <button
      {...props}
      type={type}
      className={`cs-chip${className ? ` ${className}` : ""}`}
      aria-pressed={pressed}
    >
      {pressed && <span aria-hidden="true">✓ </span>}
      {children}
    </button>
  );
}
