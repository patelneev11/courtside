import { useId, type ComponentPropsWithoutRef } from "react";

type InputProps = Omit<ComponentPropsWithoutRef<"input">, "children"> & {
  label: string;
  hint?: string;
  error?: string;
};

export function Input({
  label,
  hint,
  error,
  id,
  className,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return (
    <div className="cs-field">
      <label htmlFor={inputId}>{label}</label>
      <input
        {...props}
        id={inputId}
        className={`cs-input${className ? ` ${className}` : ""}`}
        aria-invalid={error ? true : invalid}
        aria-describedby={[describedBy, hintId, errorId].filter(Boolean).join(" ") || undefined}
      />
      {hint && <small id={hintId}>{hint}</small>}
      {error && <small id={errorId} className="cs-field-error">{error}</small>}
    </div>
  );
}
