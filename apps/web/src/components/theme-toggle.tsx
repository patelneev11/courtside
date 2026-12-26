"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type SessionTheme = "day" | "night";

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", cb);
  };
}

function getSnapshot(): SessionTheme {
  const attr = document.documentElement.dataset.theme;
  if (attr === "night" || attr === "day") return attr;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "night" : "day";
}

function getServerSnapshot(): SessionTheme {
  return "day";
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  function toggle() {
    const next: SessionTheme = theme === "day" ? "night" : "day";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("courtside-theme", next);
    } catch {
      // ignore storage restrictions
    }
    listeners.forEach((cb) => cb());
  }

  const isNight = theme === "night";
  const label = isNight ? "Night Session" : "Day Session";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${isNight ? "Day Session (light)" : "Night Session (dark)"} mode`}
      title={`Currently ${label} — click to switch`}
      className={
        compact
          ? "inline-flex size-9 items-center justify-center rounded-full border border-ink/12 bg-bg/80 text-muted transition-colors hover:border-primary/50 hover:text-ink dark:border-accent/40"
          : "inline-flex items-center gap-2 rounded-full border border-ink/12 bg-bg/80 px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-primary/50 hover:text-ink dark:border-accent/40"
      }
    >
      {isNight ? (
        <Moon size={14} strokeWidth={1.5} className="text-primary" aria-hidden />
      ) : (
        <Sun size={14} strokeWidth={1.5} className="text-primary" aria-hidden />
      )}
      {!compact && <span className="whitespace-nowrap">{label}</span>}
    </button>
  );
}
