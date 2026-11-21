import { Check, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

export type SkillTone = "matched" | "missing-required" | "missing-preferred" | "missing";

const STYLES: Record<SkillTone, string> = {
  matched: "border-good/25 bg-good-soft text-good",
  "missing-required": "border-bad/25 bg-bad-soft text-bad",
  "missing-preferred": "border-warn/30 bg-warn-soft text-warn",
  missing: "border-warn/30 bg-warn-soft text-warn",
};

export function SkillTag({ name, tone }: { name: string; tone: SkillTone }) {
  const Icon = tone === "matched" ? Check : Minus;
  return (
    <li className={cn("inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm", STYLES[tone])} data-tone={tone}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">{name}</span>
    </li>
  );
}
