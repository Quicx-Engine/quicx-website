# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers who run work queues where memory is scarce or must be predictable: robots and edge-AI boards (Linux on arm64), small servers, and one server shared by many customers, each with its own daemon and budget. They write producers and workers in Java (Maven Central client) or C (libquicx, no malloc), read datasheets and benchmark write-ups, and judge a tool by its measurements and its stated limits. A second audience reads the site as evidence: award juries and conference reviewers checking that every claim has a script behind it.

## Product Purpose

Quicx is a task queue daemon written in C. You give it a memory budget at startup; it maps that budget once and never asks the OS for more, reports exactly what it uses, and gives back what a burst needed once the queue drains. When the budget is full it keeps the most valuable work: a task can evict a less valuable waiting task, but only when its allocator proves the freed memory fits the new one. It exists because a robot the author worked on crashed when its memory ran out. Success: a developer installs it with one command, submits a first task in Java or C within minutes, and trusts the memory ceiling.

## Positioning

A queue that knows its own memory to the byte. Other queues either grow until the OS stops them or refuse new work when full; Quicx keeps a hard ceiling and decides what to keep by value, evicting only when apool (its page allocator) proves the room exists. As far as the author found, no other task queue combines an exact budget, value-aware keeping and proven room.

## Operating Context

Install: `curl -fsSL https://quicx.dev/install.sh | sh` (Linux and macOS, x86-64 and arm64, checksums against SHA256SUMS). Run `quicx start` with a `quicx.conf` (`[memory] pool_size`), watch it with `quicx status`, talk to it over QXP (6-byte header, 13 message types) from the Java or C client. Docs are the main working surface after the landing page.

## Capabilities and Constraints

- Fixed memory budget mapped once (default 8 MiB); apool hands 16 KiB pages to the block sizes traffic sends and returns them when empty.
- Value levels 0 to 15; workers get the highest level first; level 15 is never evicted.
- At-least-once delivery since 2.2.0. One daemon per core. Payloads up to 1,024 B by default.
- Not durable: no persistence, no dead-lettering, no delayed or named queues, no hard real-time deadlines.
- Terminology: apool (lowercase), QXP, value level, budget, page, block.

## Brand Commitments

- Name "Quicx", the existing logo (`public/quicx-logo.svg`) and Quicx orange `#ff5700` stay.
- Voice: plain, first-hand, measured; no slogans, no long dashes, no hype; limits stated as plainly as strengths.
- The user asked for a design that is unique to Quicx, at the quality level of github.com and cloudflare.com, without copying either. Earlier complaints about the old site: shouting all-caps headlines, too dense, dated, "looks AI generated".

## Evidence on Hand

Every number lives in `src/lib/benchmarks.ts`, each measured by a script in the Quicx repository (docs/README.md maps claim to script to raw output): 81,900 tasks/s end to end on one thread, 49 µs median latency, 46,593 tasks of 100 B in 8 MiB, about 35 KB binary on Linux, 2,080 KB held after a burst drains, 100 % of valuable tasks done under overload against 31.6 % for a refusing queue, 1.92x from two daemons on two cores. Tests: 155 unit, 42 end-to-end, 26 C client checks. There are no customers, logos, testimonials or pricing: never invent them.

## Product Principles

1. Prove, don't claim: every figure on the site is measured and traceable.
2. Show the mechanism working: the memory budget and what it keeps should be visible, not described.
3. Limits are part of the product: what Quicx does not do is stated as clearly as what it does.
4. Small and exact over big and vague: the product is 35 KB and counts bytes; the site should feel the same.
