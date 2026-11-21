import { cn } from "@/lib/utils";

export function ProgressBar({
  value,
  max,
  label,
  toneClass = "bg-accent",
  className,
}: {
  value: number;
  max: number;
  label: string;
  toneClass?: string;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-surface-2", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-700 ease-out", toneClass)} style={{ width: `${pct}%` }} />
    </div>
  );
}
