import { ArrowDown, ArrowUp } from "lucide-react";

export function Move({ move }: { move: number }) {
  if (move === 0) return <span className="text-xs text-muted">–</span>;
  const Icon = move > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={`flex items-center justify-end font-mono text-xs ${move > 0 ? "text-accent dark:text-primary" : "text-muted"}`}>
      <Icon size={12} strokeWidth={1.5} aria-hidden />{Math.abs(move)}
      <span className="sr-only">{move > 0 ? "up" : "down"}</span>
    </span>
  );
}
