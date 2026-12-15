"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export const INSTALL_COMMAND = "curl -fsSL https://quicx.dev/install.sh | sh";

/** The install one-liner as a working control: the whole bar copies. */
export function InstallCommand({
  tone = "default",
  emphasis = false,
  compact = false,
  className,
}: {
  tone?: "default" | "onOrange";
  /** The page's primary action: the copy control carries the accent. */
  emphasis?: boolean;
  /** Icon-only copy control, so the whole command fits a narrow cell. */
  compact?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(INSTALL_COMMAND);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard can be denied (insecure context, sandboxed frame); the
      // command stays selectable as text.
    }
  };

  const onOrange = tone === "onOrange";

  return (
    <div
      className={cn(
        "ink flex w-full items-center gap-2 overflow-hidden rounded-[3px] border py-1.5 pl-4 pr-1.5 font-mono text-[13px]",
        onOrange
          ? "border-quicx-on-orange bg-quicx-on-orange text-quicx-text"
          : "border-transparent bg-quicx-bg text-quicx-text",
        className
      )}
    >
      {/* Never clipped: when the line does not fit, it breaks at a space, so the
          URL stays whole and "| sh" moves to the next line. */}
      <code className="flex min-w-0 flex-1 items-start gap-3 py-2 leading-[1.55]">
        <span aria-hidden className="select-none text-quicx-dim">
          $
        </span>
        <span className="min-w-0 [overflow-wrap:anywhere]">{INSTALL_COMMAND}</span>
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? "Install command copied" : "Copy install command"}
        title={compact ? "Copy install command" : undefined}
        className={cn(
          "flex h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-[2px] font-control text-[13px] transition-colors",
          compact ? "w-9" : "px-3",
          emphasis
            ? "bg-quicx-orange text-quicx-on-orange hover:bg-quicx-orange-bright active:bg-quicx-orange-deep"
            : "text-quicx-muted hover:bg-quicx-text/[0.06] hover:text-quicx-text"
        )}
      >
        {copied ? (
          <>
            <Check aria-hidden className={emphasis ? "copy-check size-3.5" : "copy-check size-3.5 text-quicx-orange-bright"} />
            {!compact && "Copied"}
          </>
        ) : (
          <>
            <Copy aria-hidden className="size-3.5" />
            {!compact && "Copy"}
          </>
        )}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? "Copied to clipboard" : ""}
      </span>
    </div>
  );
}
