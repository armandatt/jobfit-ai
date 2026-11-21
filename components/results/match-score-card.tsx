import { Card } from "@/components/ui/card";
import { scoreCategory } from "@/lib/client/score-category";
import { cn } from "@/lib/utils";

const R = 52;
const C = 2 * Math.PI * R;

export function MatchScoreCard({ score }: { score: number }) {
  const cat = scoreCategory(score);
  const dash = (Math.max(0, Math.min(100, score)) / 100) * C;
  return (
    <Card aria-labelledby="score-title" className="flex flex-col items-center justify-center px-6 py-7 text-center">
      <h2 id="score-title" className="text-sm font-medium text-fg-muted">
        Overall match
      </h2>
      <div className="relative mt-4 h-40 w-40 sm:h-44 sm:w-44" role="img" aria-label={`Match score ${score} out of 100: ${cat.label}`}>
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r={R} fill="none" strokeWidth="10" className="stroke-surface-2" />
          <circle
            cx="60"
            cy="60"
            r={R}
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            className={cn(cat.stroke, "transition-[stroke-dasharray] duration-1000 ease-out")}
            strokeDasharray={`${dash} ${C}`}
            data-testid="score-arc"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden="true">
          <span className="text-5xl font-semibold tracking-tight tabular-nums">{score}</span>
          <span className="text-xs text-fg-subtle">out of 100</span>
        </div>
      </div>
      <p className={cn("mt-4 text-base font-semibold", cat.text)}>{cat.label}</p>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-fg-muted">
        How well this resume matches this job description, using the five-criteria rubric. It is <strong className="font-medium text-fg">not</strong>{" "}
        a prediction of whether you will be hired.
      </p>
    </Card>
  );
}
