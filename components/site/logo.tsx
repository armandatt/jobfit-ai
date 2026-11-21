/** Two overlapping frames: resume + role, aligned. */
export function Logo({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
      <rect x="2.5" y="4.5" width="12" height="15" rx="2.5" className="stroke-fg" strokeWidth="1.6" />
      <rect x="9.5" y="4.5" width="12" height="15" rx="2.5" className="fill-accent/15 stroke-accent" strokeWidth="1.6" />
      <path d="M12.5 12.2l1.8 1.8 3.4-3.6" className="stroke-accent" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
