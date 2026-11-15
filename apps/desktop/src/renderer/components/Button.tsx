import type { ButtonHTMLAttributes, ReactNode } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly intent?: "primary" | "neutral" | "copper" | "danger";
  readonly emphasis?: "solid" | "outline" | "ghost";
  readonly busy?: boolean;
  readonly icon?: ReactNode;
}

export function Button({
  intent = "neutral",
  emphasis = "outline",
  busy = false,
  icon,
  children,
  className = "",
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`button button--${intent} button--${emphasis} ${className}`.trim()}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...props}
    >
      <span className="button__content" aria-hidden={busy || undefined}>{icon}{children}</span>
      {busy ? <span className="button__busy">Working…</span> : null}
    </button>
  );
}

