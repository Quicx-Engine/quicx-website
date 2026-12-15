import { Container } from "./primitives";
import { StowagePlan } from "./StowagePlan";

/** After the tour, the same rule as a toy: hold the button and flood the hold. */
export function TryIt() {
  return (
    <section id="try" aria-labelledby="try-title" className="border-y border-quicx-line bg-quicx-bg-3/40">
      <Container className="py-20 lg:py-28">
        <div className="grid grid-cols-1 gap-x-12 gap-y-5 lg:grid-cols-12 lg:items-end">
          <h2 id="try-title" className="display text-[clamp(2rem,3.7vw,3.125rem)] text-quicx-text lg:col-span-7">
            Now flood it yourself.
          </h2>
          <p className="max-w-[44ch] text-[18px] leading-[1.55] text-quicx-muted lg:col-span-5 lg:justify-self-end lg:pb-1">
            Hold the button to submit faster than the workers drain, and watch the budget hold.
          </p>
        </div>
        <div className="mt-10 border border-quicx-line-strong bg-quicx-bg-2 plan-grid shadow-[0_24px_48px_-36px_rgba(12,34,51,0.3)]">
          <div className="bg-quicx-bg-2/85">
            <StowagePlan />
          </div>
        </div>
      </Container>
    </section>
  );
}
