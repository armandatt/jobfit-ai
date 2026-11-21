import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "./logo";

export function SiteHeader() {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-border bg-bg/85 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-[15px] font-semibold tracking-tight" aria-label="ResumeFit AI home">
          <Logo />
          ResumeFit AI
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <Link href="/#how-it-works" className="hidden rounded-md px-3 py-1.5 text-sm text-fg-muted hover:text-fg sm:inline-block">
            How it works
          </Link>
          <Link href="/#privacy" className="hidden rounded-md px-3 py-1.5 text-sm text-fg-muted hover:text-fg sm:inline-block">
            Privacy
          </Link>
          <ButtonLink href="/analyze" size="sm">
            Analyze resume
          </ButtonLink>
        </nav>
      </div>
    </header>
  );
}
