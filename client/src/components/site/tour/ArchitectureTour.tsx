"use client";

import { useEffect, useRef } from "react";
import { ArrowDown } from "lucide-react";
import { ADMISSION_RUN, HEADLINE, MEMORY_RUN, SEVERAL_DAEMONS } from "@/lib/benchmarks";
import { ButtonLink, ArrowGlyph, TextLink } from "../primitives";
import { InstallCommand } from "../InstallCommand";
import {
  COLOR,
  FIRST,
  FPS,
  Hold,
  MAXS,
  NBAYS,
  NPROD,
  NWORK,
  Routes,
  SIZES,
  T_DRAIN,
  T_END,
  T_FLOOD,
  T_SPLIT,
  bayX,
  bayY,
  buildRun,
  clamp01,
  drawBays,
  drawCallout,
  drawDimension,
  drawFrame,
  drawGhost,
  drawLoopLabel,
  drawLanding,
  drawPacket,
  drawTag,
  drawTrail,
  easeInOut,
  easeOut,
  easeTravel,
  frameState,
  ink,
  layout,
  lerp,
  levelColor,
  lowerBound,
  packetSize,
  pickLevel,
  pickSize,
  rng,
  slotRect,
  span,
  type Arrival,
  type Dispatch,
  type Evict,
  type Fonts,
  type Layout,
  type PageEvent,
  type Pt,
  type Run,
} from "./scene";

/* -------------------------------------------------------------------------- */
/* Chapters                                                                    */
/* -------------------------------------------------------------------------- */

const pct = (s: string) => Number.parseFloat(s.replace(/[^\d.]/g, ""));
const worst = (r: (typeof ADMISSION_RUN)[number]) => Math.min(pct(r.steadyDone), pct(r.burstDone));

type Chapter = {
  id: string;
  name: string;
  title: string;
  body: React.ReactNode;
  figure?: React.ReactNode;
  link: { href: string; label: string };
};

function Figures({ items }: { items: { value: string; unit: React.ReactNode }[] }) {
  return (
    <dl className="mt-7 grid grid-cols-2 border-y border-quicx-line">
      {items.map((f, i) => (
        <div
          key={f.value}
          className={`flex flex-col gap-1 py-4 ${
            i >= 2 ? "border-t border-quicx-line" : ""
          } ${
            // an odd last figure takes the whole row, under the pair
            i === items.length - 1 && i % 2 === 0 && i > 0
              ? "col-span-2"
              : i % 2 === 1
                ? "border-l border-quicx-line pl-5"
                : "pr-5"
          }`}
        >
          <dt className="order-2 text-[13px] font-medium text-quicx-dim">{f.unit}</dt>
          <dd className="order-1 text-[26px] font-semibold leading-none tracking-[-0.015em] text-quicx-text tabular-nums">
            {f.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const ADMISSION = [
  { name: "Evict the least valuable", run: ADMISSION_RUN[3], ours: true },
  { name: "Evict the oldest", run: ADMISSION_RUN[2] },
  { name: "Refuse new tasks", run: ADMISSION_RUN[1] },
];

const CHAPTERS: Chapter[] = [
  {
    id: "budget",
    name: "Mapped once",
    title: "One budget, mapped once.",
    body: (
      <>
        At startup Quicx maps its whole budget in one go: 8 MiB by default, 512 pages of 16 KiB. After that
        it never asks the operating system for another byte, whatever the traffic does.
      </>
    ),
    figure: (
      <Figures
        items={[
          { value: "8 MiB", unit: "mapped at startup" },
          { value: "0 B", unit: "asked for after that" },
        ]}
      />
    ),
    link: { href: "/docs/configuration", label: "Set the budget" },
  },
  {
    id: "submit",
    name: "Submit",
    title: "A task arrives over QXP.",
    body: (
      <>
        A producer sends the task in Quicx&rsquo;s own binary protocol: a 6-byte header (version, type,
        length), then the payload. A plain{" "}
        <code className="font-mono text-[0.86em] text-quicx-text">MSG_SUBMIT</code> is level 8;{" "}
        <code className="font-mono text-[0.86em] text-quicx-text">MSG_SUBMIT_VALUED</code> carries a level from
        0 to 15. The daemon answers{" "}
        <code className="font-mono text-[0.86em] text-quicx-text">MSG_OK</code>{" "}
        with the task&rsquo;s id.
      </>
    ),
    link: { href: "/docs/binary-protocol", label: "QXP, byte by byte" },
  },
  {
    id: "stow",
    name: "Stow",
    title: "Stowed by size.",
    body: (
      <>
        apool turns the task into one block, a 64-byte record with the payload right behind it, and puts it in
        a page that holds blocks of one size only.
      </>
    ),
    link: { href: "/docs/allocator", label: "How apool works" },
  },
  {
    id: "fill",
    name: "Fill",
    title: "Traffic decides the shape.",
    body: (
      <>
        There are no fixed shares between sizes. Pages go to the sizes that are actually arriving, so the
        same 8 MiB holds far more. Here producers submit faster than the workers take tasks, and the budget
        fills.
      </>
    ),
    figure: (
      <Figures
        items={[
          { value: HEADLINE.capacity, unit: "tasks of 100 B in 8 MiB" },
          { value: HEADLINE.capacityBefore, unit: "with the old fixed split" },
        ]}
      />
    ),
    link: { href: "/docs/allocator", label: "Pages that follow the traffic" },
  },
  {
    id: "full",
    name: "Full",
    title: "When it is full, value decides.",
    body: (
      <>
        With no free block left, a new task evicts the oldest task of the lowest level below its own, if
        that block fits, or it is refused with{" "}
        <code className="font-mono text-[0.86em] text-quicx-text">MSG_ERROR 0x01</code>. Level 15 is never
        evicted.
      </>
    ),
    figure: (
      <figure className="mt-7 border-y border-quicx-line py-4">
        <figcaption className="text-[13px] font-medium text-quicx-dim">
          Valuable tasks finished, worse of a steady flood and a burst
        </figcaption>
        <ul className="mt-3 space-y-2.5">
          {ADMISSION.map((r) => (
            <li key={r.name} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_3.75rem] items-center gap-3">
              <span className={`text-[13px] ${r.ours ? "font-semibold text-quicx-text" : "text-quicx-muted"}`}>
                {r.name}
              </span>
              <span aria-hidden className="relative h-2.5 bg-quicx-text/[0.06]">
                <span
                  className="absolute inset-y-0 left-0"
                  style={{ width: `${worst(r.run)}%`, background: r.ours ? "var(--value-high)" : "var(--value-std)" }}
                />
              </span>
              <span className="text-right font-mono text-[12px] tabular-nums text-quicx-text">
                {worst(r.run)}&nbsp;%
              </span>
            </li>
          ))}
        </ul>
      </figure>
    ),
    link: { href: "/docs/benchmarks#when-full", label: "The admission run" },
  },
  {
    id: "dispatch",
    name: "Dispatch",
    title: "The most valuable work goes first.",
    body: (
      <>
        Idle workers get tasks with <code className="font-mono text-[0.86em] text-quicx-text">MSG_TASK</code>,
        highest level first, oldest first within a level. Orange and navy leave the hold before steel.
      </>
    ),
    figure: (
      <Figures
        items={[
          { value: `${HEADLINE.latencyUs} µs`, unit: "median, submit to done" },
          { value: HEADLINE.throughput, unit: "tasks/s on one thread" },
          {
            value: SEVERAL_DAEMONS.ratio,
            unit: (
              <>
                the work of one, with two daemons on two cores{" "}
                <span className="whitespace-nowrap">({SEVERAL_DAEMONS.machine})</span>
              </>
            ),
          },
        ]}
      />
    ),
    link: { href: "/docs/benchmarks", label: "How it was measured" },
  },
  {
    id: "done",
    name: "Done",
    title: "Done, and the memory goes back.",
    body: (
      <>
        The worker answers <code className="font-mono text-[0.86em] text-quicx-text">MSG_DONE</code>{" "}
        and the
        daemon passes it on to the producer. Blocks go back to their pages, and empty pages back to the pool.
      </>
    ),
    figure: (
      <Figures
        items={[
          { value: MEMORY_RUN.full, unit: "with the queue full" },
          { value: MEMORY_RUN.afterBurst, unit: "after the burst" },
        ]}
      />
    ),
    link: { href: "/docs/architecture", label: "The whole daemon" },
  },
];

/* -------------------------------------------------------------------------- */
/* Timing                                                                      */
/* -------------------------------------------------------------------------- */

/** How long each movement takes: in run seconds on the scroll, in seconds in the live hold. */
type Timing = {
  arrive: number; // producer to slot
  evict: number; // slot down to the lane and away aft
  dispatch: number; // slot to worker
  done: number; // MSG_DONE round the plan
  ignite: number; // a block unfolding in its slot
  ghost: number; // the outline a taken task leaves
  flash: number; // a slot that just evicted, outlined red
  lit: number; // a producer or worker lit after it handles a task
  page: number; // a page changing its block size
};

const RUN_T: Timing = {
  arrive: 0.55,
  evict: 1.1,
  dispatch: 0.7,
  done: 1.2,
  ignite: 0.32,
  ghost: 0.3,
  flash: 0.35,
  lit: 0.45,
  page: 0.45,
};

const LIVE_T: Timing = {
  arrive: 1.2,
  evict: 1.6,
  dispatch: 1.3,
  done: 1.9,
  ignite: 0.55,
  ghost: 0.5,
  flash: 0.5,
  lit: 0.9,
  page: 0.7,
};

/** Chapter 3 plays in chapter progress: the landing and the page taking its size. */
const STOW_LAND = 0.42;
const STOW_T: Timing = { ...RUN_T, arrive: 1e-4, lit: 0, ignite: 0.16, page: 0.22 };
/** Chapter 3, once task one is in: three more 256 B tasks join its page, first fit, and workers take them, highest level first. */
const JOIN = [
  { prod: 0, level: 10, slot: 1, land: 1.2, leave: 5.3, worker: 1 },
  { prod: 2, level: 13, slot: 2, land: 2.1, leave: 4.6, worker: 0 },
  { prod: 1, level: 9, slot: 3, land: 3.0, leave: 6.0, worker: 2 },
];
const JOIN_PERIOD = 7.6;
const JOIN_T: Timing = { ...LIVE_T, arrive: 1.1, dispatch: 1.1 };

/** The timed events the traffic renderer plays, and the hold they act on. */
type Traffic = {
  lv: Int8Array;
  lvOff: number;
  cl: Int8Array;
  clOff: number;
  arrivals: Arrival[];
  evicts: Evict[];
  dispatches: Dispatch[];
  pages: PageEvent[];
};

/* -------------------------------------------------------------------------- */
/* Hero traffic: a small live hold                                             */
/* -------------------------------------------------------------------------- */

const trim = (list: { t: number }[], before: number) => {
  let n = 0;
  while (n < list.length && list[n].t < before) n++;
  if (n > 0) list.splice(0, n);
};

class Ambient {
  hold = new Hold();
  t = 0;
  arrivals: Arrival[] = [];
  dispatches: Dispatch[] = [];
  evicts: Evict[] = [];
  pages: PageEvent[] = [];
  /** The hold as drawn: tasks still on their way are not aboard yet. */
  view = new Int8Array(NBAYS * MAXS).fill(-1);
  private prevCls = new Int8Array(NBAYS).fill(-1);
  private arrive = 0;
  private work = 0;
  private worker = 0;
  private rand = rng(915);

  seed() {
    for (let i = 0; i < 48; i++) this.submit(-10);
    this.arrivals.length = 0;
    this.prevCls.set(this.hold.cls);
    this.refresh();
  }

  private submit(now: number) {
    const size = pickSize(this.rand());
    const level = pickLevel(this.rand());
    const prod = Math.floor(this.rand() * NPROD);
    // Dated by when it lands, as in the run; its block is taken from now.
    const t = now + LIVE_T.arrive;
    const out = this.hold.submit(size, level, t, prod);
    if (out === 2) return; // refused: the stage does not draw refusals
    this.arrivals.push({ t, prod, size, level, out, bay: this.hold.bay, slot: this.hold.slot });
  }

  step(dt: number) {
    this.t += dt;
    // Traffic that breathes: a slow swell with a quicker ripple on it.
    const rate = 6.5 + 3 * Math.sin(this.t * 0.42) + 1.5 * Math.sin(this.t * 1.31 + 1);
    this.arrive += rate * dt;
    while (this.arrive >= 1) {
      this.arrive -= 1;
      this.submit(this.t);
    }
    this.work += this.hold.stowed * 0.14 * dt;
    while (this.work >= 1) {
      this.work -= 1;
      const i = this.hold.next(this.t);
      if (i < 0) {
        this.work = 0;
        break;
      }
      const b = Math.floor(i / MAXS);
      const k = i % MAXS;
      this.dispatches.push({
        t: this.t,
        bay: b,
        slot: k,
        size: this.hold.cls[b],
        level: this.hold.level[i],
        worker: this.worker++ % NWORK,
        prod: this.hold.prod[i],
      });
      this.hold.free(b, k);
    }
    for (let b = 0; b < NBAYS; b++) {
      if (this.hold.cls[b] === this.prevCls[b]) continue;
      this.pages.push({ t: this.t, bay: b, from: this.prevCls[b], to: this.hold.cls[b] });
      this.prevCls[b] = this.hold.cls[b];
    }
    trim(this.arrivals, this.t - 3);
    trim(this.dispatches, this.t - 4);
    trim(this.pages, this.t - 2);
    this.refresh();
  }

  private refresh() {
    const { level, born } = this.hold;
    for (let i = 0; i < level.length; i++) this.view[i] = born[i] > this.t ? -1 : level[i];
  }

  /** Tasks aboard, not counting those still on their way. */
  aboard() {
    let n = 0;
    for (let i = 0; i < this.view.length; i++) if (this.view[i] >= 0) n++;
    return n;
  }
}

/* -------------------------------------------------------------------------- */
/* The tour                                                                    */
/* -------------------------------------------------------------------------- */

type Cam = { x: number; y: number; z: number };

const INTRO_S = 1.6; // the hero plotting itself in, once, on first view
const PLAY = [0, 3.2, 3.4, 3.6]; // seconds for chapters 1 to 3 to reach their finished picture
const Q_REST = 0.9; // a chapter's finished picture, as a share of its sequence
const SUBMIT_HOLD = 1.3; // the finished submit stays this long, then runs again
const RUN_SPEED = 0.7; // run seconds per second in chapters 4 to 7
const CAM_DELAY = 0.12; // the camera sets off once the crossfade is under way
const CAM_S = 1.1;
const XF = 0.4; // crossfade between pictures

const fmt = new Intl.NumberFormat("en-US");

export function ArchitectureTour() {
  const rootRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chapterRefs = useRef<(HTMLElement | null)[]>([]);
  const stepRef = useRef<HTMLSpanElement>(null);
  const countRefs = useRef<(HTMLElement | null)[]>([]);
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const root = rootRef.current;
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!root || !wrap || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const css = getComputedStyle(document.documentElement);
    const fonts: Fonts = {
      mono: css.getPropertyValue("--font-jetbrains-mono").trim() || "ui-monospace, monospace",
      sans: css.getPropertyValue("--font-barlow").trim() || "system-ui, sans-serif",
    };

    const run: Run = buildRun();
    const ambient = new Ambient();
    ambient.seed();

    // Event sources: the precomputed run, the live hold, and the close-up chapters.
    const runSrc: Traffic = {
      lv: run.levels,
      lvOff: 0,
      cl: run.cls,
      clOff: 0,
      arrivals: run.arrivals,
      evicts: run.evicts,
      dispatches: run.dispatches,
      pages: run.pages,
    };
    const liveSrc: Traffic = {
      lv: ambient.view,
      lvOff: 0,
      cl: ambient.hold.cls,
      clOff: 0,
      arrivals: ambient.arrivals,
      evicts: ambient.evicts,
      dispatches: ambient.dispatches,
      pages: ambient.pages,
    };
    const emptyLv = new Int8Array(NBAYS * MAXS).fill(-1);
    const emptyCl = new Int8Array(NBAYS).fill(-1);
    const firstLv = new Int8Array(NBAYS * MAXS).fill(-1);
    firstLv[FIRST.bay * MAXS + FIRST.slot] = FIRST.level;
    const firstCl = new Int8Array(NBAYS).fill(-1);
    firstCl[FIRST.bay] = FIRST.size;
    const emptySrc: Traffic = { lv: emptyLv, lvOff: 0, cl: emptyCl, clOff: 0, arrivals: [], evicts: [], dispatches: [], pages: [] };
    const stowSrc: Traffic = {
      lv: emptyLv,
      lvOff: 0,
      cl: emptyCl,
      clOff: 0,
      arrivals: [{ t: STOW_LAND, prod: FIRST.prod, size: FIRST.size, level: FIRST.level, out: 0, bay: FIRST.bay, slot: FIRST.slot }],
      evicts: [],
      dispatches: [],
      pages: [{ t: STOW_LAND, bay: FIRST.bay, from: -1, to: FIRST.size }],
    };
    const joinLv = new Int8Array(NBAYS * MAXS).fill(-1);
    const joinSrc: Traffic = {
      lv: joinLv,
      lvOff: 0,
      cl: firstCl,
      clOff: 0,
      arrivals: JOIN.map((j) => ({ t: j.land, prod: j.prod, size: FIRST.size, level: j.level, out: 0 as const, bay: FIRST.bay, slot: j.slot })),
      evicts: [],
      dispatches: JOIN.map((j) => ({ t: j.leave, bay: FIRST.bay, slot: j.slot, size: FIRST.size, level: j.level, worker: j.worker, prod: j.prod })).sort(
        (a, b) => a.t - b.t
      ),
      pages: [],
    };

    /* ---- size, layout and camera --------------------------------------- */
    let L: Layout = layout(1, 1);
    let R = new Routes(L);
    let W = 0;
    let H = 0;
    let dpr = 1;
    let camFull: Cam = { x: 0, y: 0, z: 1 };
    let camA: Cam = camFull;
    let camB: Cam = camFull;
    let dirty = true;
    let resized = false;
    const resize = () => {
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      const d = Math.min(window.devicePixelRatio || 1, 2);
      if (w === 0 || h === 0 || (w === W && h === H && d === dpr)) return;
      W = w;
      H = h;
      dpr = d;
      dirty = true;
      resized = true;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      L = layout(W, H);
      R = new Routes(L);
      // Full view; A looks at the bow for the submit; B at bay 01, with room to its right for the notes.
      camFull = { x: W / 2, y: H / 2, z: 1 };
      const bx = bayX(L, FIRST.bay);
      const by = bayY(L, FIRST.bay);
      if (L.wide) {
        const zA = 1.5;
        camA = { z: zA, x: W / (2 * zA) + 2, y: L.corridorY - (0.1 * H) / zA };
        const zB = Math.min(2.4, (0.6 * H) / L.bayH);
        camB = { z: zB, x: bx + L.bayW / 2 + (0.18 * W) / zB, y: by + L.bayH / 2 + (0.03 * H) / zB };
      } else {
        camA = camFull;
        const zB = Math.min(3, (0.58 * H) / L.bayH, (0.42 * W) / L.bayW);
        camB = { z: zB, x: bx + L.bayW / 2 + (0.2 * W) / zB, y: by + L.bayH / 2 + (0.05 * H) / zB };
      }
    };
    resize();

    const mixCam = (a: Cam, b: Cam, t: number): Cam => {
      const e = easeInOut(t);
      return { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), z: Math.exp(lerp(Math.log(a.z), Math.log(b.z), e)) };
    };
    // Where each chapter looks: the whole plan, the bow for the submit, bay 01 for the stow.
    const camOf = (c: number) => (c === 2 ? camA : c === 3 ? camB : camFull);

    let cam: Cam = camFull;
    let px = 1;
    const toWorld = () =>
      ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.x * cam.z), dpr * (H / 2 - cam.y * cam.z));
    const toScreen = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const S = (x: number, y: number): Pt => ({ x: (x - cam.x) * cam.z + W / 2, y: (y - cam.y) * cam.z + H / 2 });

    /* ---- scroll position → chapter position in [0, 8] ------------------ */
    const chapters = chapterRefs.current.filter(Boolean) as HTMLElement[];
    const targetG = () => {
      const vh = window.innerHeight;
      const line = vh * (window.innerWidth >= 1024 ? 0.5 : 0.74);
      const first = chapters[1].getBoundingClientRect().top;
      let g = clamp01(window.scrollY / Math.max(1, first + window.scrollY - line));
      for (let i = 1; i < chapters.length; i++) {
        const r = chapters[i].getBoundingClientRect();
        if (r.top > line) break;
        g = i + clamp01((line - r.top) / Math.max(1, r.height));
      }
      return Math.min(g, chapters.length - 0.0001);
    };

    let active = -1;
    const setActive = (c: number) => {
      if (c === active) return;
      const first = active < 0;
      active = c;
      chapters.forEach((el, i) => el.toggleAttribute("data-active", i === c));
      const el = stepRef.current;
      if (el) {
        el.textContent = c === 0 ? "Live" : `${c} / ${CHAPTERS.length} · ${CHAPTERS[c - 1].name}`;
        if (!reduce && !first)
          el.animate([{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], {
            duration: 340,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
          });
      }
    };

    const counts = [-1, -1];
    const setCounts = (stowed: number, evicted: number) => {
      const next = [stowed, evicted];
      for (let i = 0; i < 2; i++) {
        if (counts[i] === next[i]) continue;
        counts[i] = next[i];
        const el = countRefs.current[i];
        if (el) el.textContent = fmt.format(next[i]);
      }
    };

    const bars = new Float32Array(CHAPTERS.length).fill(-1);
    const setBars = (g: number) => {
      for (let i = 0; i < CHAPTERS.length; i++) {
        const v = clamp01(g - (i + 1));
        if (Math.abs(v - bars[i]) < 0.002) continue;
        bars[i] = v;
        const el = barRefs.current[i];
        if (el) el.style.transform = `scaleX(${v.toFixed(4)})`;
      }
    };

    /* ---- playback: the scroll picks the chapter, time plays it --------- */
    // Each run chapter's stretch of the run. The last one stays a moment on the empty hold, every page back in the pool.
    const WIN = [
      [0, T_FLOOD],
      [T_FLOOD, T_DRAIN],
      [T_DRAIN, T_SPLIT],
      [T_SPLIT, T_END + 0.8],
    ] as const;
    // Reduced motion: where each run chapter rests; the last just after its first page goes back, with cargo still aboard.
    const restS = (c: number) => {
      const [a, b] = WIN[c - 4];
      return c === 7 ? Math.min(T_END, run.freedAt + 0.1) : a + (b - a) * 0.88;
    };

    let ch = Math.min(CHAPTERS.length, Math.floor(targetG()));
    let from = ch; // the chapter before this one
    let sw = reduce ? 1e6 : 0; // seconds since this chapter came up: camera, focus, notes
    let tc = reduce ? 1e6 : 0; // the chapter's own clock, which a loop starts over
    let s = ch >= 4 ? (reduce ? restS(ch) : WIN[ch - 4][0]) : 0; // run seconds, chapters 4 to 7
    let clk = 0;
    let camFrom: Cam = camOf(ch);
    let introT = !reduce && ch === 0 ? 0 : INTRO_S;

    // A change of picture (another chapter, a loop starting over) fades the last frame out over the new one.
    const snap = document.createElement("canvas");
    const snapCtx = snap.getContext("2d");
    let xf = 1;
    const fadeFromHere = () => {
      if (reduce || !snapCtx || canvas.width === 0) return;
      if (snap.width !== canvas.width || snap.height !== canvas.height) {
        snap.width = canvas.width;
        snap.height = canvas.height;
      }
      snapCtx.setTransform(1, 0, 0, 1, 0, 0);
      snapCtx.fillStyle = COLOR.paper;
      snapCtx.fillRect(0, 0, snap.width, snap.height);
      snapCtx.drawImage(canvas, 0, 0);
      xf = 0;
    };

    const show = (c: number) => {
      fadeFromHere();
      camFrom = cam;
      from = ch;
      ch = c;
      sw = reduce ? 1e6 : 0;
      tc = reduce ? 1e6 : 0;
      if (c >= 4) s = reduce ? restS(c) : WIN[c - 4][0];
      dirty = true;
      setActive(c);
    };

    /* ---- traffic: one renderer for the live hold and the run ----------- */
    const st = frameState();
    const pageK = new Float32Array(NBAYS);
    const pageFrom = new Int8Array(NBAYS);
    const pt: Pt = { x: 0, y: 0 };

    type SceneOpts = {
      alpha?: number;
      cargo?: number;
      mapped?: number;
      reveal?: number;
      os?: number;
      phase?: { in: number; out: number; done: number };
      /** One task in this many sends MSG_DONE visibly; 0 for none. */
      doneEvery?: number;
      highlight?: number;
      highlightK?: number;
      focus?: number;
      focusK?: number;
      /** Last say over who is lit, after the events have had theirs. */
      lit?: () => void;
    };

    const traffic = (s: number, src: Traffic, T: Timing, o: SceneOpts = {}) => {
      const alpha = o.alpha ?? 1;

      // Who is lit: a producer as it sends, a worker as it receives.
      st.prodLit.fill(0);
      st.workLit.fill(0);
      if (!reduce) {
        for (let i = lowerBound(src.arrivals, s - T.lit); i < src.arrivals.length; i++) {
          const a = src.arrivals[i];
          if (a.t > s + T.arrive) break;
          const age = s - (a.t - T.arrive);
          if (age >= 0 && age < T.lit) {
            const lit = (1 - age / T.lit) * alpha;
            if (lit > st.prodLit[a.prod]) {
              st.prodLit[a.prod] = lit;
              st.prodLv[a.prod] = a.level;
            }
          }
        }
        for (let i = lowerBound(src.dispatches, s - T.dispatch - T.lit); i < src.dispatches.length; i++) {
          const d = src.dispatches[i];
          const age = s - (d.t + T.dispatch);
          if (age < 0) break;
          if (age >= T.lit) continue;
          const lit = (1 - age / T.lit) * alpha;
          if (lit > st.workLit[d.worker]) {
            st.workLit[d.worker] = lit;
            st.workLv[d.worker] = d.level;
          }
        }
      }
      o.lit?.();
      const ph = reduce ? undefined : o.phase;
      st.phaseIn = ph?.in ?? 0;
      st.phaseOut = ph?.out ?? 0;
      st.phaseDone = ph?.done ?? 0;
      st.os = o.os ?? 0;
      st.reveal = o.reveal ?? 1;
      st.quiet = o.focusK ?? 0;
      drawFrame(ctx, R, fonts, st, px);

      // Pages that just changed their block size.
      pageK.fill(1);
      for (let i = lowerBound(src.pages, s - T.page); i < src.pages.length && src.pages[i].t <= s; i++) {
        const e = src.pages[i];
        pageK[e.bay] = (s - e.t) / T.page;
        pageFrom[e.bay] = e.from;
      }
      drawBays(ctx, L, fonts, src.lv, src.lvOff, src.cl, src.clOff, {
        alpha,
        cargo: o.cargo,
        mapped: o.mapped,
        highlight: o.highlight,
        highlightK: o.highlightK,
        focus: o.focus,
        focusK: o.focusK,
        pageK: reduce ? undefined : pageK,
        pageFrom,
        px,
      });
      if (reduce || alpha <= 0) {
        drawLoopLabel(ctx, L, fonts, st);
        return;
      }

      // Blocks unfolding where tasks just landed.
      ctx.globalAlpha = alpha;
      for (let i = lowerBound(src.arrivals, s - T.ignite); i < src.arrivals.length; i++) {
        const a = src.arrivals[i];
        if (a.t > s) break;
        drawLanding(ctx, L, slotRect(L, a.bay, a.size, a.slot), a.level, (s - a.t) / T.ignite, px);
      }
      ctx.globalAlpha = 1;
      // The outline a taken task leaves behind.
      for (let i = lowerBound(src.dispatches, s - T.ghost); i < src.dispatches.length; i++) {
        const d = src.dispatches[i];
        if (d.t > s) break;
        drawGhost(ctx, slotRect(L, d.bay, d.size, d.slot), levelColor(d.level), (s - d.t) / T.ghost, px, alpha);
      }
      // Slots that just evicted a task, outlined red for a beat.
      for (let i = lowerBound(src.evicts, s - T.flash); i < src.evicts.length; i++) {
        const e = src.evicts[i];
        if (e.t > s) break;
        const r = slotRect(L, e.bay, e.size, e.slot);
        ctx.strokeStyle = COLOR.refused;
        ctx.globalAlpha = 0.85 * (1 - (s - e.t) / T.flash) * alpha;
        ctx.lineWidth = px;
        ctx.strokeRect(r.x - 0.5 * px, r.y - 0.5 * px, r.w + px, r.h + px);
        ctx.globalAlpha = 1;
      }

      const tw = L.tag * 0.9;
      // Evicted tasks drop to the lane and leave aft.
      for (let i = lowerBound(src.evicts, s - T.evict); i < src.evicts.length; i++) {
        const e = src.evicts[i];
        if (e.t > s) break;
        const path = R.evict(e.bay, e.size, e.slot);
        const u = (s - e.t) / T.evict;
        const drop = R.drop(e.bay, e.size, e.slot);
        const along = (v: number) =>
          v < 0.3 ? easeOut(v / 0.3) * drop : drop + (path.total - drop) * Math.pow((v - 0.3) / 0.7, 1.7);
        const d = along(u);
        const fade = alpha * (1 - span(u, 0.62, 1));
        drawTrail(ctx, path, along(Math.max(0, u - 0.08)), d, e.level, tw, fade);
        path.at(d, pt);
        drawTag(ctx, L, pt.x, pt.y, e.size, e.level, 1 - span(u, 0, 0.22), fade, COLOR.refused, px);
      }
      // Dispatches: out of the slot, along the deck, off the stern to a worker.
      for (let i = lowerBound(src.dispatches, s - T.dispatch); i < src.dispatches.length; i++) {
        const dp = src.dispatches[i];
        if (dp.t > s) break;
        const path = R.dispatch(dp.bay, dp.size, dp.slot, dp.worker);
        const u = (s - dp.t) / T.dispatch;
        const d = easeTravel(u) * path.total;
        const fade = alpha * (1 - span(u, 0.92, 1));
        drawTrail(ctx, path, easeTravel(Math.max(0, u - 0.1)) * path.total, d, dp.level, tw, fade);
        path.at(d, pt);
        drawTag(ctx, L, pt.x, pt.y, dp.size, dp.level, 1 - span(u, 0, 0.2), fade, undefined, px);
      }
      // Arrivals in flight.
      for (let i = lowerBound(src.arrivals, s); i < src.arrivals.length; i++) {
        const a = src.arrivals[i];
        if (a.t - s > T.arrive) break;
        if (a.t <= s) continue;
        const u = 1 - (a.t - s) / T.arrive;
        const path = R.arrival(a.prod, a.bay, a.size, a.slot);
        const d = easeTravel(u) * path.total;
        drawTrail(ctx, path, easeTravel(Math.max(0, u - 0.1)) * path.total, d, a.level, tw, alpha);
        path.at(d, pt);
        drawTag(ctx, L, pt.x, pt.y, a.size, a.level, 0, alpha, undefined, px);
      }
      // MSG_DONE back round the plan to the producer.
      const every = o.doneEvery ?? 0;
      if (L.wide && every > 0) {
        ctx.fillStyle = ink(0.75);
        for (let i = lowerBound(src.dispatches, s - T.dispatch - T.done); i < src.dispatches.length; i++) {
          const dp = src.dispatches[i];
          const t0 = dp.t + T.dispatch;
          if (t0 > s) break;
          if (i % every) continue;
          const u = (s - t0) / T.done;
          if (u >= 1) continue;
          const path = R.done(dp.worker, dp.prod);
          const d = easeTravel(u) * path.total;
          ctx.globalAlpha = alpha * (1 - span(u, 0.94, 1));
          path.at(d, pt);
          ctx.fillRect(pt.x - 1.5, pt.y - 1.5, 3, 3);
        }
        ctx.globalAlpha = 1;
      }
      drawLoopLabel(ctx, L, fonts, st);
    };

    /* ---- chapters -------------------------------------------------------- */
    const drawScene = () => {
      const k = span(sw, CAM_DELAY, CAM_DELAY + CAM_S);
      const ke = easeInOut(k);
      cam = mixCam(camFrom, camOf(ch), k);
      px = 1 / cam.z;
      toScreen();
      ctx.clearRect(0, 0, W, H);
      toWorld();
      const c = ch;

      if (c === 0) {
        // The hero: the live hold, plotted in once on first view.
        const intro = clamp01(introT / INTRO_S);
        const ph = ambient.t * 16;
        traffic(ambient.t, liveSrc, LIVE_T, {
          cargo: span(intro, 0.45, 1),
          mapped: span(intro, 0.08, 0.7),
          reveal: intro,
          phase: { in: ph, out: ph, done: ph },
          doneEvery: 1,
        });
        setCounts(ambient.aboard(), 0);
        return;
      }

      // Chapters 1 to 3 play to their finished picture at q = 0.9; the lines keep running.
      const q = c <= 3 ? Q_REST * clamp01(tc / PLAY[c]) : 0;
      const line = clk * 12;
      const idle = { in: line, out: line, done: line };

      if (c === 1) {
        traffic(0, emptySrc, RUN_T, { mapped: span(q, 0.35, 0.85), os: span(q, 0.12, 0.35), phase: idle });
        setCounts(0, 0);
        // One mapping from the operating system, once.
        const ax = L.wide
          ? Math.round(L.x0 + L.shipW / 2) + 0.5
          : Math.round((L.workers[1].x + L.workers[1].w + L.workers[2].x) / 2) + 0.5;
        const up = easeInOut(span(q, 0, 0.38));
        if (up > 0) {
          const y = L.osY - (L.osY - (L.keelY + 5)) * up;
          ctx.strokeStyle = ink(0.85);
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(ax, L.osY);
          ctx.lineTo(ax, y);
          if (up > 0.05) {
            ctx.moveTo(ax - 4, y + 6);
            ctx.lineTo(ax, y);
            ctx.lineTo(ax + 4, y + 6);
          }
          ctx.stroke();
        }
        toScreen();
        if (L.wide) {
          const my = Math.round((L.laneY + L.osY) / 2) + 2;
          drawCallout(ctx, fonts, "mmap, once: 8 MiB = 512 pages of 16 KiB", ax, my, ax + 10, my, span(q, 0.22, 0.55));
          drawCallout(ctx, fonts, "asked since startup: 0 B", L.W - 36, L.osY, L.W - 46, L.osY + 16, span(q, 0.6, 0.85), 1, -1);
        } else {
          drawCallout(ctx, fonts, "mmap, once: 8 MiB", ax, L.osY - 8, ax - 8, L.osY - 8, span(q, 0.22, 0.55), 1, -1, true);
          drawCallout(ctx, fonts, "asked since: 0 B", L.W - 24, L.osY, L.W - 30, L.osY + 13, span(q, 0.6, 0.85), 1, -1, true);
        }
        return;
      }

      if (c === 2) {
        // Task one leaves producer 2 as a QXP frame; MSG_OK comes back with its id. Then again.
        const path = R.arrival(FIRST.prod, FIRST.bay, FIRST.size, FIRST.slot);
        const gateD = path.near(L.gate);
        traffic(0, emptySrc, RUN_T, {
          phase: idle,
          focus: FIRST.bay,
          focusK: from === 3 ? 1 : ke,
          lit: () => {
            st.prodLit[FIRST.prod] = reduce ? 0 : Math.max(1 - span(q, 0, 0.3), span(q, 0.86, 0.9));
            st.prodLv[FIRST.prod] = FIRST.level;
          },
        });
        setCounts(0, 0);
        const u = span(q, 0, 0.5);
        const d = easeTravel(u) * gateD;
        if (!reduce) drawTrail(ctx, path, easeTravel(Math.max(0, u - 0.1)) * gateD, d, FIRST.level, L.tag * 0.9);
        path.at(d, pt);
        const tag = S(pt.x, pt.y);
        drawTag(ctx, L, pt.x, pt.y, FIRST.size, FIRST.level, 0, 1, undefined, px);
        const v = span(q, 0.58, 0.9);
        const okOn = v > 0 && v < 1;
        let ok = tag;
        if (okOn) {
          path.at(gateD * (1 - easeTravel(v)), pt);
          ctx.fillStyle = ink(0.9);
          ctx.fillRect(pt.x - 2.5 * px, pt.y + 4 * px, 5 * px, 5 * px);
          ok = S(pt.x, pt.y + 6.5 * px);
        }
        toScreen();
        // The frame itself, as a detail callout with a leader to whatever is travelling.
        const box = packetSize(L.wide);
        const bx = L.wide ? 16 : Math.round((W - box.w) / 2);
        const by = L.wide ? 18 : L.bayTop + 6;
        const fade = span(q, 0.02, 0.1);
        const lead = okOn ? ok : tag;
        if (fade > 0) {
          const sx = Math.round(Math.max(bx + 12, Math.min(bx + box.w - 12, lead.x))) + 0.5;
          const sy = lead.y > by ? by + box.h : by;
          ctx.globalAlpha = fade;
          ctx.setLineDash([2, 3]);
          ctx.strokeStyle = ink(0.5);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(lead.x, lead.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = ink(0.85);
          ctx.fillRect(lead.x - 1.5, lead.y - 1.5, 3, 3);
          ctx.globalAlpha = 1;
        }
        drawPacket(ctx, L.wide, fonts, bx, by, "MSG_SUBMIT", "task, level 8", 8, span(q, 0.04, 0.4), fade * (1 - span(q, 0.52, 0.58)), fade);
        drawPacket(ctx, L.wide, fonts, bx, by, "MSG_OK", "task id", 12, span(q, 0.58, 0.8), fade * span(q, 0.56, 0.62), 0);
        return;
      }

      if (c === 3) {
        // Task one goes on from the gate along the deck into bay 01; its page takes the size.
        const placed = q >= STOW_LAND;
        const opts: SceneOpts = { highlight: FIRST.bay, highlightK: span(q, 0.28, 0.42), focus: FIRST.bay, focusK: 1, phase: idle };
        const path = R.arrival(FIRST.prod, FIRST.bay, FIRST.size, FIRST.slot);
        const gateD = path.near(L.gate);
        if (!reduce && tc >= PLAY[3]) {
          // Then more tasks of its size join the page, and workers take them, highest level first.
          const u = (tc - PLAY[3]) % JOIN_PERIOD;
          joinLv.set(firstLv);
          let aboard = 1;
          for (const j of JOIN)
            if (u >= j.land && u < j.leave) {
              joinLv[FIRST.bay * MAXS + j.slot] = j.level;
              aboard++;
            }
          traffic(u, joinSrc, JOIN_T, opts);
          setCounts(aboard, 0);
        } else {
          stowSrc.lv = placed ? firstLv : emptyLv;
          stowSrc.cl = placed ? firstCl : emptyCl;
          traffic(q, stowSrc, STOW_T, opts);
          setCounts(placed ? 1 : 0, 0);
          if (!placed) {
            const u = span(q, 0, STOW_LAND);
            const d = gateD + easeTravel(u) * (path.total - gateD);
            if (!reduce) drawTrail(ctx, path, gateD + easeTravel(Math.max(0, u - 0.1)) * (path.total - gateD), d, FIRST.level, L.tag * 0.9);
            path.at(d, pt);
            drawTag(ctx, L, pt.x, pt.y, FIRST.size, FIRST.level, 0, 1, undefined, px);
          }
        }
        toScreen();
        // The block's anatomy: a 64 B record with the payload right behind it; then the page it lives in.
        const r = slotRect(L, FIRST.bay, FIRST.size, FIRST.slot);
        const a = S(r.x, r.y);
        const b = S(r.x + r.w, r.y + r.h);
        const split = Math.round(a.x + (b.x - a.x) * 0.25) + 0.5;
        const right = S(bayX(L, FIRST.bay) + L.bayW + 1.5, 0).x;
        const topRight = S(bayX(L, FIRST.bay) + L.bayW + 1.5, bayY(L, FIRST.bay) - 1.5);
        const small = !L.wide;
        const cut = span(q, 0.56, 0.64);
        if (cut > 0) {
          ctx.globalAlpha = cut;
          ctx.strokeStyle = COLOR.paper;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(split, a.y);
          ctx.lineTo(split, b.y);
          ctx.stroke();
          ctx.globalAlpha = 1;
          // On a wide plan the measure hangs under the bay; on a narrow one the size marking is there, so it goes over the block.
          const dy = small ? a.y - 10 : S(0, bayY(L, FIRST.bay) + L.bayH + 1.5).y + 12;
          drawDimension(ctx, fonts, a.x + 0.5, b.x - 0.5, dy, [split], ["64 B", "payload"], span(q, 0.58, 0.8), small, small);
        }
        const ex = right + (small ? 14 : 26);
        drawCallout(ctx, fonts, `one block: ${SIZES[FIRST.size].label}`, b.x, (a.y + b.y) / 2, ex, (a.y + b.y) / 2, span(q, 0.6, 0.8), 1, 1, small, W - 8);
        drawCallout(
          ctx,
          fonts,
          `one page: ${SIZES[FIRST.size].label} blocks only`,
          topRight.x,
          topRight.y,
          ex,
          topRight.y + (small ? 22 : 34),
          span(q, 0.66, 0.88),
          1,
          1,
          small,
          W - 8
        );
        return;
      }

      // Chapters 4 to 7 play their stretch of the run, over and over.
      const f = Math.max(0, Math.min(run.frames - 1, Math.floor(s * FPS)));
      runSrc.lvOff = f * NBAYS * MAXS;
      runSrc.clOff = f * NBAYS;
      traffic(s, runSrc, RUN_T, {
        phase: { in: Math.min(s, T_DRAIN) * 26, out: Math.max(0, s - T_DRAIN) * 26, done: Math.max(0, s - T_DRAIN) * 26 },
        doneEvery: 4,
        focus: FIRST.bay,
        focusK: c === 4 && from === 3 ? 1 - ke : 0,
      });
      setCounts(run.counts[f * 2], run.counts[f * 2 + 1]);
      if (!L.wide) return;
      toScreen();
      const over = L.returnY - 14;
      if (c === 5 && run.star) {
        const r = slotRect(L, run.star.bay, run.star.size, run.star.slot);
        const a = S(r.x + r.w / 2, r.y + r.h / 2);
        drawCallout(ctx, fonts, "level 15 is never evicted", a.x, a.y, a.x + 26, over, span(sw, 0.6, 1.7), 1, 1, false, W - 8);
      } else if (c === 6) {
        const ex = S(L.exit.x, L.exit.y);
        drawCallout(ctx, fonts, "MSG_TASK, highest level first", ex.x, ex.y, ex.x, over, span(sw, 0.5, 1.6), 1, -1);
      } else if (c === 7 && run.freed >= 0) {
        const a = S(bayX(L, run.freed) + L.bayW / 2, bayY(L, run.freed) - 1.5);
        drawCallout(ctx, fonts, "empty pages go back to the pool", a.x, a.y, a.x + 20, over, reduce ? 1 : span(s, run.freedAt, run.freedAt + 0.5), 1, 1, false, W - 8);
      }
    };

    const draw = () => {
      drawScene();
      if (xf < 1) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1 - easeInOut(xf);
        ctx.drawImage(snap, 0, 0);
        ctx.globalAlpha = 1;
      }
    };

    /* ---- loop ---------------------------------------------------------- */
    let raf = 0;
    let last = performance.now();
    let visible = true;
    // The progress track follows the scroll on a critically damped spring: no lurch when a wheel step lands.
    let barG = targetG();
    let barV = 0;
    // The webfonts land after the first frames: a still picture is drawn again once they are in.
    document.fonts?.ready.then(() => {
      dirty = true;
    });
    setActive(ch);

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      resize();
      if (resized) {
        resized = false;
        camFrom = camOf(ch);
        xf = 1;
      }
      // The chapter being read, with a little give at each boundary so it cannot flicker.
      const tg = targetG();
      let next = Math.min(CHAPTERS.length, Math.floor(tg));
      if (Math.abs(next - ch) === 1 && tg - Math.max(next, ch) < 0.015 && tg - Math.max(next, ch) > -0.015) next = ch;
      if (next !== ch) show(next);

      if (reduce) {
        // Each chapter shows its finished picture; nothing travels.
        setBars(tg);
        if (dirty) {
          draw();
          dirty = false;
        }
      } else {
        clk += dt;
        sw += dt;
        tc += dt;
        xf = Math.min(1, xf + dt / XF);
        if (ch === 0) {
          introT += dt;
          if (introT > INTRO_S * 0.75) ambient.step(dt);
        } else if (ch === 2 && tc >= PLAY[2] + SUBMIT_HOLD) {
          fadeFromHere();
          tc = 0;
        } else if (ch >= 4) {
          const [a, b] = WIN[ch - 4];
          s += dt * RUN_SPEED;
          if (s >= b) {
            fadeFromHere();
            s = a;
          }
        }
        if (Math.abs(tg - barG) > 1.5) {
          barG = tg - Math.sign(tg - barG) * 0.6;
          barV = 0;
        }
        for (let left = dt; left > 0; left -= 1 / 240) {
          const h = Math.min(left, 1 / 240);
          barV += (110 * (tg - barG) - 21 * barV) * h;
          barG += barV * h;
        }
        setBars(barG);
        draw();
      }
      if (visible) raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (!raf && visible) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting && !document.hidden;
        if (visible) start();
        else if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { threshold: 0 }
    );
    io.observe(root);
    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) start();
    };
    document.addEventListener("visibilitychange", onVisibility);
    start();

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <section id="tour" aria-label="How Quicx works" ref={rootRef} className="relative">
      <div className="mx-auto w-full max-w-[1520px] px-5 sm:px-8 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:gap-x-12 lg:px-10">
        {/* Hero: chapter zero, live traffic on the stage */}
        <header
          ref={(el) => {
            chapterRefs.current[0] = el;
          }}
          data-active
          className="flex flex-col justify-center py-10 sm:py-14 lg:col-start-1 lg:row-start-1 lg:min-h-[calc(100svh-var(--header-h))] lg:py-16"
        >
          <h1 className="display max-w-[14ch] text-[clamp(2.5rem,4.6vw,4.25rem)] text-quicx-text">
            Never asks the OS for another byte.
          </h1>
          <p className="mt-6 max-w-[40ch] text-[18px] leading-[1.55] text-quicx-muted">
            A task queue written in C. It runs inside a memory budget you set at startup, never uses more, and
            keeps the most valuable work when the budget is full.
          </p>
          <div className="mt-8 max-w-[30rem]">
            <InstallCommand emphasis compact />
            <p className="mt-2.5 text-[13px] text-quicx-dim">Linux and macOS, x86-64 and arm64</p>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
            <ButtonLink href="/docs/quick-start">
              Quick start
              <ArrowGlyph />
            </ButtonLink>
            <TextLink href="/docs/c-client">C client for Linux boards</TextLink>
          </div>
          <a
            href="#budget"
            className="group mt-12 hidden w-fit items-center gap-2 text-[13px] font-medium text-quicx-muted transition-colors hover:text-quicx-text lg:inline-flex"
          >
            <ArrowDown aria-hidden className="size-4 transition-transform group-hover:translate-y-0.5" />
            Follow one task through the daemon
          </a>
        </header>

        {/* The stage: pinned while the chapters scroll */}
        <div className="sticky top-[var(--header-h)] z-20 -mx-5 h-[min(48svh,420px)] md:h-[min(54svh,580px)] border-y border-quicx-line bg-quicx-bg px-3 py-2 sm:-mx-8 sm:px-5 lg:static lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:h-auto lg:border-0 lg:bg-transparent lg:p-0">
          <div className="flex h-full flex-col border border-quicx-line-strong bg-quicx-bg-2 lg:sticky lg:top-[calc(var(--header-h)+1.25rem)] lg:h-[calc(100svh-var(--header-h)-2.5rem)] lg:shadow-[0_1px_0_rgba(12,34,51,0.04),0_24px_48px_-32px_rgba(12,34,51,0.28)]">
            <div className="flex items-baseline justify-between gap-x-5 px-3 py-2 sm:px-5 lg:py-3">
              <span className="flex items-baseline gap-2.5">
                <span className="text-[13px] font-semibold text-quicx-text sm:text-[15px]">Inside the daemon</span>
                <span ref={stepRef} className="inline-block font-mono text-[12px] text-quicx-dim">
                  Live
                </span>
              </span>
              <ul aria-label="Value level" className="hidden items-center gap-x-3.5 text-[12px] text-quicx-muted sm:flex lg:max-xl:hidden">
                <li className="text-quicx-dim">Value level</li>
                {[
                  { l: "0–4", c: COLOR.low },
                  { l: "5–9", c: COLOR.std },
                  { l: "10–14", c: COLOR.high },
                  { l: "15", c: COLOR.top },
                ].map((v) => (
                  <li key={v.l} className="flex items-center gap-1.5">
                    <span aria-hidden className="size-2.5" style={{ background: v.c }} />
                    {v.l}
                  </li>
                ))}
              </ul>
            </div>
            {/* Where the tour is: one hairline per chapter, filling as it plays */}
            <div aria-hidden className="grid grid-cols-7 gap-[3px] border-b border-quicx-line">
              {CHAPTERS.map((ch, i) => (
                <span key={ch.id} className="relative h-[2px] overflow-hidden bg-quicx-text/[0.07]">
                  <span
                    ref={(el) => {
                      barRefs.current[i] = el;
                    }}
                    className="absolute inset-0 origin-left bg-quicx-text"
                    style={{ transform: "scaleX(0)" }}
                  />
                </span>
              ))}
            </div>
            <div ref={wrapRef} className="relative min-h-0 flex-1">
              <canvas ref={canvasRef} aria-hidden className="absolute inset-0 block h-full w-full" />
            </div>
            <dl className="grid grid-cols-3 gap-x-4 border-t border-quicx-line px-3 py-2 font-mono text-[12px] tabular-nums sm:px-5 lg:py-3">
              {["Stowed", "Evicted"].map((name, i) => (
                <div key={name} className="min-w-0">
                  <dt className="truncate font-sans text-[12px] text-quicx-dim">{name}</dt>
                  <dd
                    ref={(el) => {
                      countRefs.current[i] = el;
                    }}
                    className="text-[13px] text-quicx-text sm:text-[15px]"
                  >
                    0
                  </dd>
                </div>
              ))}
              <div className="min-w-0">
                <dt className="truncate font-sans text-[12px] text-quicx-dim">Asked the OS</dt>
                <dd className="text-[13px] text-quicx-orange-bright sm:text-[15px]">0 B</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Chapters */}
        <ol className="lg:col-start-1 lg:row-start-2">
          {CHAPTERS.map((ch, i) => (
            <li
              key={ch.id}
              id={ch.id}
              ref={(el) => {
                chapterRefs.current[i + 1] = el;
              }}
              className="flex min-h-[70svh] scroll-mt-[calc(var(--header-h)+min(48svh,420px))] md:scroll-mt-[calc(var(--header-h)+min(54svh,580px))] flex-col justify-start pb-16 pt-10 transition-opacity duration-500 lg:min-h-[96svh] lg:scroll-mt-[var(--header-h)] lg:justify-center lg:py-20 lg:opacity-30 lg:data-[active]:opacity-100"
            >
              <h2 className="display max-w-[18ch] text-[clamp(2rem,3vw,2.75rem)] text-quicx-text">{ch.title}</h2>
              <p className="mt-5 max-w-[44ch] text-[18px] leading-[1.6] text-quicx-muted">{ch.body}</p>
              {ch.figure && <div className="max-w-[30rem]">{ch.figure}</div>}
              <TextLink href={ch.link.href} className="mt-7">
                {ch.link.label}
              </TextLink>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
