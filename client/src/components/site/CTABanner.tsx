import { Container, ButtonLink, ArrowGlyph } from "./primitives";
import { InstallCommand } from "./InstallCommand";

/** The close: the page's one navy field, the hull under the plan. */
export function CTABanner() {
  return (
    <section aria-labelledby="get-started-title" className="ink bg-quicx-bg">
      <Container className="grid grid-cols-1 items-end gap-x-14 gap-y-10 py-20 lg:grid-cols-12 lg:py-28">
        <div className="lg:col-span-6">
          <h2
            id="get-started-title"
            className="display text-[clamp(2.25rem,4.4vw,3.75rem)] text-quicx-text"
          >
            One command away.
          </h2>
          <p className="mt-5 max-w-[44ch] text-[18px] leading-[1.65] text-quicx-muted [&_a]:text-quicx-text [&_a]:underline [&_a]:decoration-quicx-text/40 [&_a]:underline-offset-4 [&_a:hover]:decoration-quicx-orange">
            Install the daemon and send a first task in a few minutes. Nothing to sign up for.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-6">
          <InstallCommand emphasis className="border-quicx-line-strong bg-quicx-well" />
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/docs/quick-start">
              Quick start
              <ArrowGlyph />
            </ButtonLink>
          </div>
        </div>
      </Container>
    </section>
  );
}
