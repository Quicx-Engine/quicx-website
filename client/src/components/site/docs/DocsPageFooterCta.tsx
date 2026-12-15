import { ButtonLink, ArrowGlyph } from "@/components/site/primitives";

export function DocsPageFooterCta() {
  return (
    <div className="rounded-xl border border-quicx-line-strong bg-quicx-bg-2 px-6 py-8 sm:px-10 sm:py-10">
      <h3 className="display text-[clamp(1.625rem,3vw,2.125rem)] text-quicx-text">
        Configure it once. Run it forever.
      </h3>
      <p className="mt-3 max-w-[52ch] text-[16px] leading-[1.6] text-quicx-muted">
        One binary, one .conf file, a Java jar on Maven Central. The rest is just taking tasks off a
        queue.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <ButtonLink href="/docs/installation">
          Install Quicx
          <ArrowGlyph />
        </ButtonLink>
        <ButtonLink
          href="https://github.com/Quicx-Engine/Quicx-Releases"
          variant="secondary"
          external
        >
          Releases on GitHub
        </ButtonLink>
      </div>
    </div>
  );
}
