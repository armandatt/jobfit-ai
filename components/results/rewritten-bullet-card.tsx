import { CopyButton } from "./copy-button";

export function RewrittenBulletCard({ index, text }: { index: number; text: string }) {
  return (
    <li className="group flex items-start gap-3 rounded-lg border border-border bg-surface p-4 print-break-avoid">
      <span className="mt-0.5 font-mono text-xs text-fg-subtle tabular-nums" aria-hidden="true">
        {String(index + 1).padStart(2, "0")}
      </span>
      <p className="min-w-0 flex-1 text-[15px] leading-relaxed">{text}</p>
      <div className="no-print -my-1 shrink-0">
        <CopyButton text={text} label={`Copy bullet ${index + 1}`} iconOnly variant="ghost" />
      </div>
    </li>
  );
}
