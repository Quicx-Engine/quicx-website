import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function Container({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-10", className)}>
      {children}
    </div>
  );
}

/**
 * The landing page's section opener: one sentence-case heading whose second
 * clause steps back in tone, with the section's argument set beside it.
 */
export function SectionHead({
  id,
  title,
  continuation,
  children,
}: {
  id?: string;
  title: string;
  continuation?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-x-10 gap-y-5 lg:grid-cols-12 lg:items-end">
      <h2
        id={id}
        className="display max-w-[22ch] text-[clamp(2rem,3.7vw,3.125rem)] text-quicx-text lg:col-span-7"
      >
        {title}
        {continuation && (
          <>
            {" "}
            {continuation}
          </>
        )}
      </h2>
      {children && (
        <div className="max-w-[44ch] text-[18px] leading-[1.55] text-quicx-muted lg:col-span-5 lg:justify-self-end lg:pb-1">
          {children}
        </div>
      )}
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ink" | "inkOutline";

const buttonVariants: Record<ButtonVariant, string> = {
  primary:
    "bg-quicx-orange text-quicx-on-orange hover:bg-quicx-orange-bright active:bg-quicx-orange-deep",
  secondary:
    "border border-quicx-line-strong bg-quicx-bg-2 text-quicx-text hover:border-quicx-text/40 hover:bg-quicx-bg-3",
  ink: "bg-quicx-well text-white hover:bg-[#173c5e]",
  inkOutline:
    "border border-quicx-on-orange/35 text-quicx-on-orange hover:border-quicx-on-orange hover:bg-quicx-on-orange/[0.06]",
};

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  external,
}: {
  href: string;
  variant?: ButtonVariant;
  size?: "sm" | "md";
  className?: string;
  children: React.ReactNode;
  external?: boolean;
}) {
  const classes = cn(
    "group inline-flex shrink-0 items-center justify-center gap-2 rounded-[3px] font-control transition-colors duration-200",
    size === "sm" ? "h-9 px-3.5 text-[14px]" : "h-11 px-5 text-[15px]",
    buttonVariants[variant],
    className
  );
  if (external) {
    return (
      <a href={href} className={classes} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}

export function ArrowGlyph({ className }: { className?: string }) {
  return (
    <ArrowRight
      aria-hidden
      className={cn(
        "size-[15px] transition-transform duration-200 group-hover:translate-x-0.5",
        className
      )}
    />
  );
}

export function TextLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-1.5 font-control text-[15px] text-quicx-text underline decoration-quicx-text/30 decoration-1 underline-offset-[5px] transition-colors hover:decoration-quicx-orange",
        className
      )}
    >
      {children}
      <ArrowGlyph />
    </Link>
  );
}
