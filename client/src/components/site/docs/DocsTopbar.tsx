import Image from "next/image";
import Link from "next/link";
import { Menu } from "lucide-react";
import { CURRENT_VERSION } from "@/lib/version";

export function DocsTopbar({ onMenuToggle }: { onMenuToggle: () => void }) {
  return (
    <header className="fixed inset-x-0 top-0 z-[200] flex h-14 items-center gap-3 border-b border-quicx-line bg-quicx-bg px-4 sm:px-6">
      <button
        type="button"
        onClick={onMenuToggle}
        className="-ml-1 flex size-9 items-center justify-center rounded-lg text-quicx-muted transition-colors hover:bg-quicx-text/[0.04] hover:text-quicx-text lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="size-5" />
      </button>
      <Link href="/" className="flex shrink-0 items-center" aria-label="Quicx home">
        <Image
          src="/quicx-logo-ink.svg"
          alt="Quicx"
          width={90}
          height={24}
          priority
          className="h-6 w-auto select-none"
        />
      </Link>
      <span aria-hidden className="h-5 w-px bg-quicx-line-strong" />
      <Link
        href="/docs/installation"
        className="text-[15px] font-medium leading-none text-quicx-text transition-colors hover:text-quicx-orange-bright"
      >
        Docs
      </Link>

      <div className="ml-auto flex items-center gap-5 text-[14px]">
        <Link href="/" className="hidden text-quicx-muted transition-colors hover:text-quicx-text sm:block">
          Home
        </Link>
        <a
          href="https://github.com/Quicx-Engine/Quicx-Releases"
          target="_blank"
          rel="noreferrer"
          className="hidden text-quicx-muted transition-colors hover:text-quicx-text sm:block"
        >
          Releases
        </a>
        <Link
          href="/docs/changelog"
          className="rounded-[3px] border border-quicx-line-strong bg-quicx-text/[0.03] px-2.5 py-0.5 font-mono text-[12px] text-quicx-body transition-colors hover:border-quicx-text/35 hover:text-quicx-text"
          aria-label={`Version ${CURRENT_VERSION}, see changelog`}
        >
          v{CURRENT_VERSION}
        </Link>
      </div>
    </header>
  );
}
