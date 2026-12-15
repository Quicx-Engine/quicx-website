import { X } from "lucide-react";
import { LIMITATIONS } from "@/lib/benchmarks";
import { Container, TextLink } from "./primitives";

/**
 * What Quicx leaves out, by name only. The reasons, the workarounds and the
 * comparison with other queues are in the limitations and benchmarks docs.
 */
export function HonestLimits() {
  return (
    <section id="limits" aria-labelledby="limits-title" className="border-b border-quicx-line">
      <Container className="grid grid-cols-1 gap-x-12 gap-y-10 py-20 lg:grid-cols-12 lg:py-28">
        <div className="lg:col-span-5">
          <h2 id="limits-title" className="display text-[clamp(2rem,3.7vw,3.125rem)] text-quicx-text">
            What Quicx does not do.
          </h2>
          <p className="mt-5 max-w-[40ch] text-[18px] leading-[1.55] text-quicx-muted">
            It is a fast in-memory queue, not a durable one. If tasks must survive a restart, use
            beanstalkd or Redis Streams.
          </p>
          <TextLink href="/docs/limitations" className="mt-6">
            Each limit, and what to do instead
          </TextLink>
        </div>

        <ul className="grid grid-cols-1 self-end border-t border-quicx-line sm:grid-cols-2 lg:col-span-7">
          {LIMITATIONS.map((l) => (
            <li
              key={l.title}
              className="flex items-center gap-3 border-b border-quicx-line py-4 text-[15px] font-medium text-quicx-text sm:odd:pr-6 sm:even:border-l sm:even:pl-6"
            >
              <X aria-hidden className="size-4 shrink-0 text-quicx-dim" strokeWidth={2} />
              {l.title}
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
