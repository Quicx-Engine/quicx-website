/**
 * The architecture tour's scene: one daemon drawn as a ship's stowage plan,
 * producers on one side, workers on the other, the operating system below.
 *
 * Everything the scroll plays is precomputed here as one deterministic run
 * (fill, flood, drain), sampled into frames, so scrolling forward and back
 * replays exactly the same picture. The hero uses a small live version of the
 * same hold (Ambient, in the tour) for idle traffic; both are drawn by the
 * same traffic renderer from lists of timed events.
 *
 * The rules are Quicx's, in value mode: a task takes a free block of its size
 * or a free page; when there is neither it evicts the oldest task of the
 * lowest level below its own whose block it can use, or it is refused with
 * MSG_ERROR 0x01 (the stage does not draw refusals). Level 15 is never
 * evicted. Workers take the highest level first, oldest first within a level.
 * The sizes and rates are illustrative.
 *
 * Every task travels one route drawn like a pipe on a plan: straight runs with
 * rounded corners, from its producer to the gate at the bow, along the deck
 * between the tiers, and into its slot; it leaves the same way to the stern.
 */

export const COLS = 8;
export const ROWS = 16;
const UNITS = COLS * ROWS; // 128 units of 128 B: one 16 KiB page

export const SIZES = [
  { label: "128 B", w: 1, h: 1 },
  { label: "256 B", w: 2, h: 1 },
  { label: "512 B", w: 2, h: 2 },
  { label: "1 KiB", w: 4, h: 2 },
] as const;
export const SLOTS = SIZES.map((s) => UNITS / (s.w * s.h));
export const MAXS = SLOTS[0];
export const NBAYS = 8;
export const NPROD = 3;
export const NWORK = 4;

export const COLOR = {
  low: "#aebbc5",
  std: "#56789a",
  high: "#173c5e",
  top: "#ff5700",
  ink: "12, 34, 51",
  refused: "#c8321e",
  paper: "#ffffff",
};

export function levelColor(level: number) {
  if (level >= 15) return COLOR.top;
  if (level >= 10) return COLOR.high;
  if (level >= 5) return COLOR.std;
  return COLOR.low;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SIZE_MIX = [0.34, 0.34, 0.22, 0.1];
export function pickSize(r: number) {
  let acc = 0;
  for (let i = 0; i < SIZE_MIX.length; i++) {
    acc += SIZE_MIX[i];
    if (r < acc) return i;
  }
  return SIZE_MIX.length - 1;
}
export function pickLevel(r: number, top = 0.1) {
  const hi = 1 - top;
  if (r < 0.22) return 1 + Math.floor((r / 0.22) * 4); // 1–4
  if (r < 0.74) return 8; // plain SUBMIT
  if (r < hi) return 10 + Math.floor(((r - 0.74) / (hi - 0.74)) * 5); // 10–14
  return 15;
}

/* -------------------------------------------------------------------------- */
/* Easing                                                                      */
/* -------------------------------------------------------------------------- */

/** A CSS cubic-bezier as a lookup table, so canvas motion matches the page's. */
function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const N = 240;
  const table = new Float32Array(N + 1);
  const bx = (t: number) => 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t;
  const by = (t: number) => 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
  for (let i = 0; i <= N; i++) {
    const x = i / N;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (bx(mid) < x) lo = mid;
      else hi = mid;
    }
    table[i] = by((lo + hi) / 2);
  }
  return (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const f = t * N;
    const i = Math.floor(f);
    return table[i] + (table[i + 1] - table[i]) * (f - i);
  };
}

/** The page's two curves: expo-out for arrivals, a symmetric one for travel. */
export const easeExpo = cubicBezier(0.16, 1, 0.3, 1);
export const easeTravel = cubicBezier(0.45, 0, 0.25, 1);
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* -------------------------------------------------------------------------- */
/* The hold: pages, blocks and the admission rule                              */
/* -------------------------------------------------------------------------- */

export type Outcome = 0 | 1 | 2; // stowed, stowed by evicting, refused

export class Hold {
  level = new Int8Array(NBAYS * MAXS).fill(-1);
  born = new Float64Array(NBAYS * MAXS);
  prod = new Int8Array(NBAYS * MAXS);
  cls = new Int8Array(NBAYS).fill(-1);
  used = new Int16Array(NBAYS);
  stowed = 0;
  // Filled in by submit() for the caller.
  bay = -1;
  slot = -1;
  victimLevel = -1;

  place(b: number, k: number, size: number, level: number, t: number, prod: number) {
    const i = b * MAXS + k;
    if (this.cls[b] < 0) this.cls[b] = size;
    this.level[i] = level;
    this.born[i] = t;
    this.prod[i] = prod;
    this.used[b]++;
    this.stowed++;
  }

  free(b: number, k: number) {
    const i = b * MAXS + k;
    if (this.level[i] < 0) return;
    this.level[i] = -1;
    this.used[b]--;
    this.stowed--;
    if (this.used[b] === 0) this.cls[b] = -1; // the page goes back to the pool
  }

  submit(size: number, level: number, t: number, prod: number): Outcome {
    const slots = SLOTS[size];
    this.victimLevel = -1;
    for (let b = 0; b < NBAYS; b++) {
      if (this.cls[b] !== size || this.used[b] >= slots) continue;
      for (let k = 0; k < slots; k++) {
        if (this.level[b * MAXS + k] < 0) {
          this.place(b, k, size, level, t, prod);
          this.bay = b;
          this.slot = k;
          return 0;
        }
      }
    }
    for (let b = 0; b < NBAYS; b++) {
      if (this.cls[b] === -1) {
        this.place(b, 0, size, level, t, prod);
        this.bay = b;
        this.slot = 0;
        return 0;
      }
    }
    let vb = -1;
    let vk = -1;
    let vl = 99;
    let vborn = Infinity;
    for (let b = 0; b < NBAYS; b++) {
      if (this.cls[b] !== size) continue;
      for (let k = 0; k < slots; k++) {
        const l = this.level[b * MAXS + k];
        if (l < 0 || l >= 15 || l >= level) continue;
        const born = this.born[b * MAXS + k];
        if (l < vl || (l === vl && born < vborn)) {
          vb = b;
          vk = k;
          vl = l;
          vborn = born;
        }
      }
    }
    if (vb >= 0) {
      // The new task takes the victim's block in place: the page keeps its size.
      const i = vb * MAXS + vk;
      this.victimLevel = vl;
      this.level[i] = level;
      this.born[i] = t;
      this.prod[i] = prod;
      this.bay = vb;
      this.slot = vk;
      return 1;
    }
    this.bay = -1;
    this.slot = -1;
    return 2;
  }

  /** The task a worker takes next: highest level, then oldest; only tasks already aboard by `now`. */
  next(now = Infinity): number {
    let best = -1;
    let bl = -1;
    let bborn = Infinity;
    for (let b = 0; b < NBAYS; b++) {
      if (this.cls[b] < 0) continue;
      const slots = SLOTS[this.cls[b]];
      for (let k = 0; k < slots; k++) {
        const i = b * MAXS + k;
        const l = this.level[i];
        if (l < 0 || this.born[i] > now) continue;
        if (l > bl || (l === bl && this.born[i] < bborn)) {
          best = i;
          bl = l;
          bborn = this.born[i];
        }
      }
    }
    return best;
  }
}

/* -------------------------------------------------------------------------- */
/* The run the scroll plays                                                    */
/* -------------------------------------------------------------------------- */

export const FPS = 30;
export const T_FLOOD = 4; // budget filling until here
export const T_DRAIN = 8; // arrivals stop, workers take over
export const T_SPLIT = 11; // the valuable work has gone by here
export const T_END = 14;

/** Arrivals are dated by when they land in their slot. Refused tasks are not drawn, so not recorded. */
export type Arrival = { t: number; prod: number; size: number; level: number; out: Outcome; bay: number; slot: number };
export type Evict = { t: number; bay: number; slot: number; size: number; level: number };
/** Dispatches are dated by when the task leaves its slot. */
export type Dispatch = { t: number; bay: number; slot: number; size: number; level: number; worker: number; prod: number };
/** A page changing its block size: from -1 when taken from the pool, to -1 when it goes back. */
export type PageEvent = { t: number; bay: number; from: number; to: number };

export type Run = {
  frames: number;
  levels: Int8Array; // frames × NBAYS × MAXS
  cls: Int8Array; // frames × NBAYS
  counts: Int32Array; // frames × 2: stowed, evicted
  arrivals: Arrival[];
  evicts: Evict[];
  dispatches: Dispatch[];
  pages: PageEvent[];
  /** A level-15 task on the upper tier that sits out the whole flood, for the chapter's callout. */
  star: { bay: number; size: number; slot: number } | null;
  /** The first page that goes back to the pool in the last chapter, and when. */
  freed: number;
  freedAt: number;
};

/** Task one: the task chapters 2 and 3 follow, from producer 2 into bay 01. */
export const FIRST = { prod: 1, size: 1, level: 8, bay: 0, slot: 0 };

export function buildRun(): Run {
  const frames = Math.round(T_END * FPS) + 1;
  const levels = new Int8Array(frames * NBAYS * MAXS);
  const cls = new Int8Array(frames * NBAYS);
  const counts = new Int32Array(frames * 2);
  const arrivals: Arrival[] = [];
  const evicts: Evict[] = [];
  const dispatches: Dispatch[] = [];
  const pages: PageEvent[] = [];
  const hold = new Hold();
  const rand = rng(20261210);
  hold.place(FIRST.bay, FIRST.slot, FIRST.size, FIRST.level, -1, FIRST.prod);
  const prevCls = Int8Array.from(hold.cls);

  let evicted = 0;
  let arriveDebt = 0;
  let workDebt = 0;
  let workRate = 0;
  let worker = 0;
  const dt = 1 / FPS;

  const snap = (f: number) => {
    levels.set(hold.level, f * NBAYS * MAXS);
    cls.set(hold.cls, f * NBAYS);
    counts[f * 2] = hold.stowed;
    counts[f * 2 + 1] = evicted;
    for (let b = 0; b < NBAYS; b++) {
      if (hold.cls[b] === prevCls[b]) continue;
      pages.push({ t: f * dt, bay: b, from: prevCls[b], to: hold.cls[b] });
      prevCls[b] = hold.cls[b];
    }
  };
  snap(0);

  for (let f = 1; f < frames; f++) {
    const t0 = (f - 1) * dt;
    const rate = t0 < T_FLOOD ? 115 : t0 < T_DRAIN ? 150 : 0;
    arriveDebt += rate * dt;
    while (arriveDebt >= 1) {
      arriveDebt -= 1;
      const t = t0 + rand() * dt;
      const size = pickSize(rand());
      const level = pickLevel(rand(), 0.045);
      const prod = Math.floor(rand() * NPROD);
      const out = hold.submit(size, level, t, prod);
      if (out === 2) continue;
      arrivals.push({ t, prod, size, level, out, bay: hold.bay, slot: hold.slot });
      if (out === 1) {
        evicted++;
        evicts.push({ t, bay: hold.bay, slot: hold.slot, size, level: hold.victimLevel });
      }
    }
    if (t0 >= T_DRAIN) {
      if (workRate === 0) workRate = hold.stowed / (T_END - T_DRAIN - 0.4);
      workDebt += workRate * dt;
      while (workDebt >= 1) {
        workDebt -= 1;
        const i = hold.next();
        if (i < 0) break;
        const b = Math.floor(i / MAXS);
        const k = i % MAXS;
        dispatches.push({
          t: t0 + rand() * dt,
          bay: b,
          slot: k,
          size: hold.cls[b],
          level: hold.level[i],
          worker: worker++ % NWORK,
          prod: hold.prod[i],
        });
        hold.free(b, k);
      }
    }
    snap(f);
  }
  const byT = (a: { t: number }, b: { t: number }) => a.t - b.t;
  arrivals.sort(byT);
  evicts.sort(byT);
  dispatches.sort(byT);

  // The callout's level-15 task: aboard by the start of the flood chapter, on the
  // upper tier, as far aft as possible so the callout has room.
  let star: Run["star"] = null;
  const fs = Math.round(T_FLOOD * FPS) * NBAYS * MAXS;
  const fe = Math.round(T_DRAIN * FPS) * NBAYS * MAXS;
  for (let b = 2; b >= 1 && !star; b--) {
    const size = cls[Math.round(T_FLOOD * FPS) * NBAYS + b];
    if (size < 0) continue;
    for (let k = SLOTS[size] - 1; k >= 0; k--) {
      const i = b * MAXS + k;
      if (levels[fs + i] === 15 && levels[fe + i] === 15) {
        star = { bay: b, size, slot: k };
        break;
      }
    }
  }
  const freedEv = pages.find((p) => p.t >= T_SPLIT && p.to < 0 && p.bay < NBAYS / 2);
  return {
    frames,
    levels,
    cls,
    counts,
    arrivals,
    evicts,
    dispatches,
    pages,
    star,
    freed: freedEv ? freedEv.bay : -1,
    freedAt: freedEv ? freedEv.t : T_END,
  };
}

/** First index whose t is >= value (events sorted by t). */
export function lowerBound(list: { t: number }[], value: number) {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/* -------------------------------------------------------------------------- */
/* Layout                                                                      */
/* -------------------------------------------------------------------------- */

export type Box = { x: number; y: number; w: number; h: number };
export type Pt = { x: number; y: number };
export type Layout = {
  W: number;
  H: number;
  wide: boolean;
  pitch: number;
  /** Side of a task in flight: one unit, a little smaller than a slot. */
  tag: number;
  bayW: number;
  bayH: number;
  bayGap: number;
  perRow: number;
  tierGap: number;
  x0: number;
  shipW: number;
  bayTop: number;
  holdBottom: number;
  /** Wide only: the run along the deck, between the tiers, that tasks travel. */
  corridorY: number;
  deckY: number;
  keelY: number;
  laneY: number;
  osY: number;
  /** Wide only: the line MSG_DONE takes back over the plan. */
  returnY: number;
  bowX: number;
  sternX: number;
  /** Narrow only: the lines producers feed and workers take from. */
  prodBus: number;
  workBus: number;
  gate: Pt;
  exit: Pt;
  radius: number;
  producers: Box[];
  workers: Box[];
};

/**
 * Wide: producers left, workers right, the bays in two tiers (deck over hold)
 * with the gate at the bow and the exit at the stern, and a return line over
 * the top. Narrow: producers in a row above, workers in a row below, one tier
 * of bays; tasks are lowered in from the producers' line and lifted out to
 * the workers'.
 */
export function layout(W: number, H: number): Layout {
  const wide = W >= 600 && H >= 440;
  const pad = wide ? 22 : 12;
  const boxW = wide ? 88 : 58;
  const boxH = wide ? 30 : 22;
  const gapX = wide ? 44 : 0;
  const bayGap = wide ? 10 : 4;
  const bow = wide ? 46 : 16;
  const stern = wide ? 24 : 10;
  const perRow = wide ? NBAYS / 2 : NBAYS;
  const tiers = NBAYS / perRow;
  const tierGap = 36;
  const above = 58; // the return line and the callouts over the plan
  const below = 18 + 18 + 30 + 16; // keel, lane, operating system and its label

  const shipLeft = wide ? pad + boxW + gapX : pad;
  const shipRight = wide ? W - pad - boxW - gapX : W - pad;
  const avail = shipRight - shipLeft - bow - stern;
  const pitchW = Math.floor((avail - (perRow - 1) * bayGap + perRow) / (perRow * COLS));

  const chrome = wide ? above + (tiers - 1) * tierGap + below : boxH * 2 + 144;
  const pitchH = Math.floor((H - pad * 2 - chrome + tiers) / (tiers * ROWS));
  const pitch = Math.max(3, Math.min(wide ? 14 : 8, pitchW, pitchH));
  const tag = Math.max(3, Math.round(pitch * (wide ? 0.62 : 0.75)));

  const bayW = COLS * pitch - 1;
  const bayH = ROWS * pitch - 1;
  const shipW = perRow * bayW + (perRow - 1) * bayGap;
  const x0 = Math.round(shipLeft + bow + (avail - shipW) / 2);
  const bowX = x0 - bow;
  const sternX = x0 + shipW + stern;

  const total = chrome + tiers * bayH + (tiers - 1);
  const top = Math.round(pad + Math.max(0, (H - pad * 2 - total) / 2));

  const producers: Box[] = [];
  const workers: Box[] = [];
  if (wide) {
    const bayTop = top + above;
    const returnY = bayTop - 30;
    const holdBottom = bayTop + tiers * bayH + (tiers - 1) * tierGap;
    const corridorY = bayTop + bayH + 12;
    const deckY = corridorY + Math.ceil(tag / 2) + 3;
    const keelY = holdBottom + 18;
    const laneY = keelY + 18;
    const osY = laneY + 30;
    for (let i = 0; i < NPROD; i++)
      producers.push({ x: pad, y: Math.round(corridorY + (i - 1) * (boxH + 18) - boxH / 2), w: boxW, h: boxH });
    for (let j = 0; j < NWORK; j++)
      workers.push({ x: W - pad - boxW, y: Math.round(corridorY + (j - 1.5) * (boxH + 14) - boxH / 2), w: boxW, h: boxH });
    return {
      W, H, wide, pitch, tag, bayW, bayH, bayGap, perRow, tierGap, x0, shipW, bayTop, holdBottom, corridorY, deckY, keelY,
      laneY, osY, returnY, bowX, sternX, prodBus: 0, workBus: 0, gate: { x: bowX - 4, y: corridorY },
      exit: { x: sternX + 8, y: corridorY }, radius: 10, producers, workers,
    };
  }

  const prodBus = top + boxH + 10;
  const bayTop = prodBus + 22;
  const holdBottom = bayTop + bayH;
  const deckY = holdBottom + 6;
  const keelY = deckY + 26;
  const laneY = keelY + 14;
  const workBus = laneY + 14;
  const workRowY = workBus + 10;
  const osY = workRowY + boxH + 20;
  // Rows of boxes, no wider than they need to be, centred on the ship.
  const row = (n: number, gap: number, y: number, out: Box[]) => {
    const bw = Math.min(118, (W - pad * 2 - (n - 1) * gap) / n);
    const x = (W - (n * bw + (n - 1) * gap)) / 2;
    for (let i = 0; i < n; i++) out.push({ x: Math.round(x + i * (bw + gap)), y, w: Math.round(bw), h: boxH });
  };
  row(NPROD, 8, top, producers);
  row(NWORK, 6, workRowY, workers);
  const cx = Math.round(W / 2) + 0.5;
  return {
    W, H, wide, pitch, tag, bayW, bayH, bayGap, perRow, tierGap, x0, shipW, bayTop, holdBottom, corridorY: prodBus, deckY,
    keelY, laneY, osY, returnY: top, bowX, sternX, prodBus, workBus, gate: { x: cx, y: prodBus }, exit: { x: cx, y: workBus },
    radius: 6, producers, workers,
  };
}

export const bayX = (L: Layout, b: number) => L.x0 + (b % L.perRow) * (L.bayW + L.bayGap);
export const bayY = (L: Layout, b: number) => L.bayTop + Math.floor(b / L.perRow) * (L.bayH + L.tierGap);

export function slotRect(L: Layout, bay: number, size: number, slot: number): Box {
  const s = SIZES[size];
  const perRow = COLS / s.w;
  const col = (slot % perRow) * s.w;
  const row = Math.floor(slot / perRow) * s.h;
  const x = bayX(L, bay) + col * L.pitch;
  const y = bayY(L, bay) + L.bayH - (row + s.h) * L.pitch + 1; // stowed from the bottom tier up
  return { x, y, w: s.w * L.pitch - 1, h: s.h * L.pitch - 1 };
}

const centre = (r: Box): Pt => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Where a producer's frames leave, and where a worker receives. */
export function prodPort(L: Layout, i: number): Pt {
  const b = L.producers[i];
  return L.wide ? { x: b.x + b.w, y: b.y + b.h / 2 } : { x: Math.round(b.x + b.w / 2) + 0.5, y: b.y + b.h };
}
export function workPort(L: Layout, j: number): Pt {
  const b = L.workers[j];
  return L.wide ? { x: b.x, y: b.y + b.h / 2 } : { x: Math.round(b.x + b.w / 2) + 0.5, y: b.y };
}

/* -------------------------------------------------------------------------- */
/* Routes                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * A route: straight runs joined by rounded corners, sampled once so a point a
 * given distance along it costs a binary search.
 */
export class Path {
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  readonly acc: Float32Array;
  readonly total: number;

  constructor(points: Pt[], radius: number) {
    const p: Pt[] = [];
    for (const q of points) {
      const l = p[p.length - 1];
      if (!l || Math.abs(l.x - q.x) > 0.01 || Math.abs(l.y - q.y) > 0.01) p.push(q);
    }
    const xs: number[] = [p[0].x];
    const ys: number[] = [p[0].y];
    for (let i = 1; i < p.length - 1; i++) {
      const a = p[i - 1];
      const b = p[i];
      const c = p[i + 1];
      const l1 = Math.hypot(b.x - a.x, b.y - a.y);
      const l2 = Math.hypot(c.x - b.x, c.y - b.y);
      const r = Math.min(radius, l1 / 2, l2 / 2);
      const sx = b.x - ((b.x - a.x) / l1) * r;
      const sy = b.y - ((b.y - a.y) / l1) * r;
      const ex = b.x + ((c.x - b.x) / l2) * r;
      const ey = b.y + ((c.y - b.y) / l2) * r;
      for (let k = 0; k <= 6; k++) {
        const t = k / 6;
        const u = 1 - t;
        xs.push(u * u * sx + 2 * u * t * b.x + t * t * ex);
        ys.push(u * u * sy + 2 * u * t * b.y + t * t * ey);
      }
    }
    if (p.length > 1) {
      xs.push(p[p.length - 1].x);
      ys.push(p[p.length - 1].y);
    }
    this.xs = Float32Array.from(xs);
    this.ys = Float32Array.from(ys);
    this.acc = new Float32Array(xs.length);
    for (let i = 1; i < xs.length; i++) this.acc[i] = this.acc[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
    this.total = this.acc[xs.length - 1];
  }

  /** The point a distance d along the route, written into out. */
  at(d: number, out: Pt): Pt {
    const n = this.xs.length;
    if (d <= 0 || n < 2) {
      out.x = this.xs[0];
      out.y = this.ys[0];
      return out;
    }
    if (d >= this.total) {
      out.x = this.xs[n - 1];
      out.y = this.ys[n - 1];
      return out;
    }
    let lo = 1;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.acc[mid] < d) lo = mid + 1;
      else hi = mid;
    }
    const seg = this.acc[lo] - this.acc[lo - 1];
    const t = seg > 0 ? (d - this.acc[lo - 1]) / seg : 1;
    out.x = this.xs[lo - 1] + (this.xs[lo] - this.xs[lo - 1]) * t;
    out.y = this.ys[lo - 1] + (this.ys[lo] - this.ys[lo - 1]) * t;
    return out;
  }

  /** Distance along the route of the sample nearest a point. */
  near(pt: Pt) {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < this.xs.length; i++) {
      const d = (this.xs[i] - pt.x) ** 2 + (this.ys[i] - pt.y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return this.acc[best];
  }

  /** Adds the stretch between d0 and d1 to the current canvas path. */
  trace(ctx: CanvasRenderingContext2D, d0: number, d1: number) {
    const a = this.at(d0, { x: 0, y: 0 });
    ctx.moveTo(a.x, a.y);
    for (let i = 0; i < this.xs.length; i++) {
      if (this.acc[i] <= d0) continue;
      if (this.acc[i] >= d1) break;
      ctx.lineTo(this.xs[i], this.ys[i]);
    }
    const b = this.at(d1, a);
    ctx.lineTo(b.x, b.y);
  }
}

/** Every route of one layout, built on first use. */
export class Routes {
  private cache = new Map<number, Path>();
  private drops = new Map<number, number>();
  constructor(readonly L: Layout) {}

  /** How far an evicted task falls before it turns aft along the lane. */
  drop(bay: number, size: number, slot: number) {
    const key = (bay * 4 + size) * MAXS + slot;
    let d = this.drops.get(key);
    if (d === undefined) {
      const s = centre(slotRect(this.L, bay, size, slot));
      d = this.evict(bay, size, slot).near({ x: s.x, y: this.L.laneY });
      this.drops.set(key, d);
    }
    return d;
  }

  private get(key: number, make: () => Pt[]) {
    let p = this.cache.get(key);
    if (!p) {
      p = new Path(make(), this.L.radius);
      this.cache.set(key, p);
    }
    return p;
  }

  private bendIn(i: number) {
    return Math.round((prodPort(this.L, i).x + this.L.gate.x) / 2) + 0.5;
  }
  private bendOut(j: number) {
    return Math.round((this.L.exit.x + workPort(this.L, j).x) / 2) + 0.5;
  }

  /** Producer to the gate: the drawn feed line. */
  feed(prod: number) {
    const L = this.L;
    return this.get(1e8 + prod, () => {
      const a = prodPort(L, prod);
      if (!L.wide) return [a, { x: a.x, y: L.prodBus }];
      const bx = this.bendIn(prod);
      return [a, { x: bx, y: a.y }, { x: bx, y: L.gate.y }, L.gate];
    });
  }

  /** The exit to a worker: the drawn take line. */
  take(worker: number) {
    const L = this.L;
    return this.get(2e8 + worker, () => {
      const b = workPort(L, worker);
      const bx = this.bendOut(worker);
      return [L.exit, { x: bx, y: L.exit.y }, { x: bx, y: b.y }, b];
    });
  }

  arrival(prod: number, bay: number, size: number, slot: number) {
    const L = this.L;
    return this.get(3e8 + ((prod * NBAYS + bay) * 4 + size) * MAXS + slot, () => {
      const a = prodPort(L, prod);
      const s = centre(slotRect(L, bay, size, slot));
      if (!L.wide) return [a, { x: a.x, y: L.prodBus }, { x: s.x, y: L.prodBus }, s];
      const bx = this.bendIn(prod);
      return [a, { x: bx, y: a.y }, { x: bx, y: L.gate.y }, L.gate, { x: s.x, y: L.corridorY }, s];
    });
  }

  dispatch(bay: number, size: number, slot: number, worker: number) {
    const L = this.L;
    return this.get(4e8 + ((worker * NBAYS + bay) * 4 + size) * MAXS + slot, () => {
      const s = centre(slotRect(L, bay, size, slot));
      const b = workPort(L, worker);
      if (!L.wide) return [s, { x: s.x, y: L.workBus }, { x: b.x, y: L.workBus }, b];
      const bx = this.bendOut(worker);
      return [s, { x: s.x, y: L.corridorY }, L.exit, { x: bx, y: L.exit.y }, { x: bx, y: b.y }, b];
    });
  }

  evict(bay: number, size: number, slot: number) {
    const L = this.L;
    return this.get(5e8 + (bay * 4 + size) * MAXS + slot, () => {
      const s = centre(slotRect(L, bay, size, slot));
      return [s, { x: s.x, y: L.laneY }, { x: L.W - (L.wide ? 96 : 72), y: L.laneY }];
    });
  }

  /** MSG_DONE from a worker back to its producer, round the plan (wide only). */
  done(worker: number, prod: number) {
    const L = this.L;
    return this.get(6e8 + worker * NPROD + prod, () => {
      const w = L.workers[worker];
      const p = L.producers[prod];
      const wy = w.y + w.h / 2;
      const py = p.y + p.h / 2;
      return [{ x: w.x + w.w, y: wy }, { x: L.W - 9.5, y: wy }, { x: L.W - 9.5, y: L.returnY }, { x: 9.5, y: L.returnY }, { x: 9.5, y: py }, { x: p.x, y: py }];
    });
  }

  /** The drawn return line: up the right margin, over the plan, down the left. */
  loop() {
    const L = this.L;
    return this.get(7e8, () => {
      const w = L.workers[NWORK - 1];
      const p = L.producers[NPROD - 1];
      return [{ x: L.W - 9.5, y: w.y + w.h / 2 }, { x: L.W - 9.5, y: L.returnY }, { x: 9.5, y: L.returnY }, { x: 9.5, y: p.y + p.h / 2 }];
    });
  }
}

/* -------------------------------------------------------------------------- */
/* Drawing                                                                     */
/* -------------------------------------------------------------------------- */

export const ink = (a: number) => `rgba(${COLOR.ink}, ${a})`;

export type Fonts = { mono: string; sans: string };

/** What the fixed parts of the drawing show at one moment. */
export type FrameState = {
  /** Dash offsets, in px travelled, of the feed lines, take lines and return line. */
  phaseIn: number;
  phaseOut: number;
  phaseDone: number;
  /** Emphasis of the operating system line, 0–1. */
  os: number;
  /** How lit each producer and worker is, 0–1, and the level it last sent or took. */
  prodLit: Float32Array;
  prodLv: Int8Array;
  workLit: Float32Array;
  workLv: Int8Array;
  /** The drawing plotting itself in: 0 nothing, 1 complete. */
  reveal: number;
  /** How far the return line steps back while one bay has the focus, 0–1. */
  quiet: number;
};

export function frameState(): FrameState {
  return {
    phaseIn: 0,
    phaseOut: 0,
    phaseDone: 0,
    os: 0,
    prodLit: new Float32Array(NPROD),
    prodLv: new Int8Array(NPROD),
    workLit: new Float32Array(NWORK),
    workLv: new Int8Array(NWORK),
    reveal: 1,
    quiet: 0,
  };
}

/** Routes, boxes, hull, lane and the operating system line. `px` is one screen pixel in world units. */
export function drawFrame(ctx: CanvasRenderingContext2D, R: Routes, f: Fonts, st: FrameState, px: number) {
  const L = R.L;
  const rv = st.reveal;
  const lines = span(rv, 0.35, 0.8);

  // Feed and take lines, their dashes moving the way the traffic goes.
  ctx.lineWidth = px;
  ctx.setLineDash([2, 4]);
  if (L.wide) {
    ctx.strokeStyle = ink(0.26 * lines);
    ctx.lineDashOffset = -st.phaseIn;
    for (let i = 0; i < NPROD; i++) {
      const p = R.feed(i);
      ctx.beginPath();
      p.trace(ctx, 0, p.total);
      ctx.stroke();
    }
    ctx.lineDashOffset = -st.phaseOut;
    for (let j = 0; j < NWORK; j++) {
      const p = R.take(j);
      ctx.beginPath();
      p.trace(ctx, 0, p.total);
      ctx.stroke();
    }
    // The return line MSG_DONE takes, quieter than the routes tasks take.
    ctx.strokeStyle = ink(0.15 * lines * (1 - 0.75 * st.quiet));
    ctx.setLineDash([1, 4]);
    ctx.lineDashOffset = -st.phaseDone;
    const lp = R.loop();
    ctx.beginPath();
    lp.trace(ctx, 0, lp.total);
    for (let i = 0; i < NPROD - 1; i++) {
      const b = L.producers[i];
      ctx.moveTo(9.5, b.y + b.h / 2);
      ctx.lineTo(b.x, b.y + b.h / 2);
    }
    for (let j = 0; j < NWORK - 1; j++) {
      const b = L.workers[j];
      ctx.moveTo(b.x + b.w, b.y + b.h / 2);
      ctx.lineTo(L.W - 9.5, b.y + b.h / 2);
    }
    {
      const b = L.producers[NPROD - 1];
      ctx.moveTo(9.5, b.y + b.h / 2);
      ctx.lineTo(b.x, b.y + b.h / 2);
      const w = L.workers[NWORK - 1];
      ctx.moveTo(w.x + w.w, w.y + w.h / 2);
      ctx.lineTo(L.W - 9.5, w.y + w.h / 2);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // Narrow: stubs down from producers to their line, up from workers to theirs.
    const xs = [L.x0, L.x0 + L.shipW];
    ctx.strokeStyle = ink(0.26 * lines);
    ctx.lineDashOffset = -st.phaseIn;
    ctx.beginPath();
    for (let i = 0; i < NPROD; i++) {
      const a = prodPort(L, i);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(a.x, L.prodBus);
    }
    ctx.moveTo(Math.min(xs[0], prodPort(L, 0).x), L.prodBus);
    ctx.lineTo(Math.max(xs[1], prodPort(L, NPROD - 1).x), L.prodBus);
    ctx.stroke();
    ctx.lineDashOffset = -st.phaseOut;
    ctx.beginPath();
    for (let j = 0; j < NWORK; j++) {
      const b = workPort(L, j);
      ctx.moveTo(b.x, L.workBus);
      ctx.lineTo(b.x, b.y);
    }
    ctx.moveTo(Math.min(xs[0], workPort(L, 0).x), L.workBus);
    ctx.lineTo(Math.max(xs[1], workPort(L, NWORK - 1).x), L.workBus);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.lineDashOffset = 0;

  // Producer and worker boxes, each with a status square lit in the level it last handled.
  const boxes = span(rv, 0.3, 0.7);
  if (boxes > 0) {
    ctx.globalAlpha = boxes;
    ctx.font = `500 ${L.wide ? 12 : 10.5}px ${f.sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const sq = L.wide ? 6 : 5;
    const box = (b: Box, label: string, lit: number, lv: number) => {
      ctx.fillStyle = COLOR.paper;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = ink(0.5 + 0.3 * lit);
      ctx.lineWidth = px;
      ctx.strokeRect(b.x + 0.5 * px, b.y + 0.5 * px, b.w - px, b.h - px);
      const sx = b.x + (L.wide ? 10 : 6);
      const sy = b.y + b.h / 2 - sq / 2;
      ctx.fillStyle = ink(0.13);
      ctx.fillRect(sx, sy, sq, sq);
      if (lit > 0) {
        ctx.globalAlpha = boxes * lit;
        ctx.fillStyle = levelColor(lv);
        ctx.fillRect(sx, sy, sq, sq);
        ctx.globalAlpha = boxes;
      }
      ctx.fillStyle = ink(0.8);
      ctx.fillText(label, b.x + b.w / 2 + sq / 2 + 2, b.y + b.h / 2 + 0.5);
    };
    L.producers.forEach((b, i) => box(b, L.wide ? `producer ${i + 1}` : `prod ${i + 1}`, st.prodLit[i], st.prodLv[i]));
    L.workers.forEach((b, j) => box(b, L.wide ? `worker ${j + 1}` : `w${j + 1}`, st.workLit[j], st.workLv[j]));
    ctx.globalAlpha = 1;
  }

  // Hull: stem raked forward, flat keel, a transom at the stern. Plots itself in on reveal.
  ctx.strokeStyle = ink(0.75);
  ctx.lineWidth = 1.25 * px;
  if (rv < 1) ctx.setLineDash([span(rv, 0, 0.55) * 4 * (L.sternX - L.bowX + L.keelY - L.deckY), 1e5]);
  ctx.beginPath();
  if (L.wide) {
    ctx.moveTo(L.bowX - 12, L.deckY - 14);
    ctx.lineTo(L.bowX + 14, L.keelY - 26);
    ctx.quadraticCurveTo(L.bowX + 21, L.keelY, L.bowX + 48, L.keelY);
    ctx.lineTo(L.sternX - 16, L.keelY);
    ctx.quadraticCurveTo(L.sternX, L.keelY, L.sternX + 2, L.keelY - 16);
    ctx.lineTo(L.sternX + 6, L.deckY);
    ctx.lineTo(L.bowX - 3, L.deckY);
    ctx.lineTo(L.bowX - 12, L.deckY - 14);
  } else {
    ctx.moveTo(L.bowX - 4, L.deckY - 10);
    ctx.lineTo(L.bowX + 4, L.keelY - 10);
    ctx.quadraticCurveTo(L.bowX + 8, L.keelY, L.bowX + 22, L.keelY);
    ctx.lineTo(L.sternX - 10, L.keelY);
    ctx.quadraticCurveTo(L.sternX, L.keelY, L.sternX + 1, L.keelY - 10);
    ctx.lineTo(L.sternX + 3, L.deckY);
    ctx.lineTo(L.bowX + 2, L.deckY);
    ctx.lineTo(L.bowX - 4, L.deckY - 10);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  if (!L.wide) {
    ctx.setLineDash([3, 4]);
    ctx.strokeStyle = ink(0.22 * lines);
    ctx.lineWidth = px;
    ctx.beginPath();
    ctx.moveTo(L.bowX + 6, L.deckY + 18);
    ctx.lineTo(L.sternX, L.deckY + 18);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Lane for evicted tasks, with its arrow drawn, not typed.
  ctx.lineWidth = px;
  ctx.strokeStyle = ink(0.22 * lines);
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(L.bowX + (L.wide ? 20 : 8), L.laneY);
  ctx.lineTo(L.W - 8, L.laneY);
  ctx.stroke();
  ctx.setLineDash([]);
  if (lines > 0) {
    ctx.font = `500 10px ${f.mono}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = ink(0.5 * lines);
    ctx.fillText("evicted", L.W - 24, L.laneY - 5);
    ctx.strokeStyle = ink(0.5 * lines);
    ctx.beginPath();
    ctx.moveTo(L.W - 20, L.laneY - 8.5);
    ctx.lineTo(L.W - 10, L.laneY - 8.5);
    ctx.moveTo(L.W - 13, L.laneY - 11.5);
    ctx.lineTo(L.W - 10, L.laneY - 8.5);
    ctx.lineTo(L.W - 13, L.laneY - 5.5);
    ctx.stroke();
  }

  // The operating system, which the daemon asks once.
  ctx.strokeStyle = ink((0.32 + 0.45 * st.os) * lines);
  ctx.lineWidth = px * (1 + 0.5 * st.os);
  ctx.beginPath();
  ctx.moveTo(8, L.osY);
  ctx.lineTo(L.W - 8, L.osY);
  ctx.stroke();
  if (lines > 0) {
    ctx.font = `500 10px ${f.mono}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = ink((0.5 + 0.3 * st.os) * lines);
    ctx.fillText("operating system", 10, L.osY + 15);
  }
}

/** The return line's name, drawn after the traffic so passing messages go under it (wide only). */
export function drawLoopLabel(ctx: CanvasRenderingContext2D, L: Layout, f: Fonts, st: FrameState) {
  const a = span(st.reveal, 0.35, 0.8) * (1 - 0.75 * st.quiet);
  if (!L.wide || a <= 0) return;
  ctx.font = `500 10px ${f.mono}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const tw = ctx.measureText("MSG_DONE").width;
  const mx = Math.round(L.W / 2);
  ctx.fillStyle = COLOR.paper;
  ctx.fillRect(mx - tw / 2 - 6, L.returnY - 6, tw + 12, 12);
  ctx.fillStyle = ink(0.45 * a);
  ctx.fillText("MSG_DONE", mx, L.returnY + 0.5);
}

export type BayOpts = {
  /** Pages printing in after the mapping: 0 nothing, 1 all eight. */
  mapped?: number;
  /** Seeded cargo stowing in, bay by bay, bottom up: 0 none, 1 all. */
  cargo?: number;
  highlight?: number;
  highlightK?: number;
  /** Quiets every bay but this one (-1: every bay) by focusK, 0–1. */
  focus?: number;
  focusK?: number;
  alpha?: number;
  /** Per bay: progress 0–1 of its last change of block size (1 = settled), and what it held before. */
  pageK?: Float32Array;
  pageFrom?: Int8Array;
  px?: number;
};

/** Bay frames, grids, labels and cargo. `lv`/`cl` are one frame of a run or a live hold. */
export function drawBays(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  f: Fonts,
  lv: Int8Array,
  lvOff: number,
  cl: Int8Array,
  clOff: number,
  opts: BayOpts = {}
) {
  const mapped = opts.mapped ?? 1;
  const cargo = opts.cargo ?? 1;
  const a = opts.alpha ?? 1;
  const px = opts.px ?? 1;
  const p = L.pitch;

  const unitGrid = (bx: number, by: number, alpha: number, rows = ROWS) => {
    if (alpha <= 0) return;
    ctx.fillStyle = ink(0.035 * alpha);
    for (let r = ROWS - rows; r < ROWS; r++)
      for (let c = 0; c < COLS; c++) ctx.fillRect(bx + c * p, by + r * p, p - 1, p - 1);
  };
  const emptyBlocks = (b: number, size: number, alpha: number) => {
    if (alpha <= 0) return;
    ctx.fillStyle = ink(0.07 * alpha);
    for (let k = 0; k < SLOTS[size]; k++) {
      const r = slotRect(L, b, size, k);
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }
  };
  let quietA = 1;
  const label = (text: string, x: number, y: number, align: CanvasTextAlign, alpha: number, dy = 0) => {
    if (alpha <= 0) return;
    ctx.textAlign = align;
    ctx.globalAlpha = alpha * quietA;
    ctx.fillText(text, x, y + dy);
    ctx.globalAlpha = quietA;
  };

  for (let b = 0; b < NBAYS; b++) {
    const bx = bayX(L, b);
    const by = bayY(L, b);
    const quiet = opts.focusK && b !== opts.focus ? 1 - 0.62 * opts.focusK : 1;
    quietA = quiet;
    ctx.globalAlpha = quiet;
    // Each page prints in on its own beat: frame first, then its grid from the bottom up.
    const k = span(mapped, b * 0.07, b * 0.07 + 0.5);
    const size = cl[clOff + b];
    const pk = opts.pageK ? opts.pageK[b] : 1;
    const from = opts.pageFrom ? opts.pageFrom[b] : size;
    const change = pk < 1 ? 1 - easeOut(pk) : 0;

    // Frame: drawn round its perimeter while mapping, brighter for a beat when the page changes.
    const hl = b === opts.highlight ? (opts.highlightK ?? 1) : 0;
    ctx.strokeStyle = ink(lerp((size < 0 ? 0.18 : 0.32) + 0.45 * change, 0.78, hl));
    ctx.lineWidth = px * (1 + 0.75 * hl);
    if (k < 1) {
      if (k <= 0) {
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.setLineDash([span(k, 0, 0.55) * 2 * (L.bayW + L.bayH + 6), 1e5]);
    }
    ctx.strokeRect(bx - 1.5, by - 1.5, L.bayW + 3, L.bayH + 3);
    ctx.setLineDash([]);

    // Bay number, odd like a real plan; on a wide plan, the block size beside it.
    ctx.font = `500 10px ${f.mono}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = ink(0.5);
    const la = span(k, 0.2, 0.6);
    label(String(b * 2 + 1).padStart(2, "0"), L.wide ? bx - 1 : bx + L.bayW / 2, by - 6, L.wide ? "left" : "center", la);
    const sizeText = (s: number) => (s < 0 ? "free" : SIZES[s].label);
    const sizeLabel = (s: number, alpha: number, dy: number) => {
      ctx.fillStyle = s < 0 ? ink(0.36) : ink(0.82);
      if (L.wide) label(sizeText(s), bx + L.bayW + 1, by - 6, "right", alpha, dy);
      else {
        ctx.font = `500 8.5px ${f.mono}`;
        label(sizeText(s), bx + L.bayW / 2, L.deckY + 13, "center", alpha, dy);
        ctx.font = `500 10px ${f.mono}`;
      }
    };
    if (change > 0 && from !== size) {
      // The old marking lifts out as the new one settles in.
      sizeLabel(from, la * change, -4 * (1 - change));
      sizeLabel(size, la * (1 - change), 4 * change);
    } else sizeLabel(size, la, 0);

    const g = span(k, 0.3, 1);
    if (g <= 0) continue;
    const rows = Math.ceil(g * ROWS);

    if (size < 0) {
      if (change > 0 && from >= 0) {
        unitGrid(bx, by, 1 - change);
        emptyBlocks(b, from, change);
      } else unitGrid(bx, by, 1, rows);
      continue;
    }
    if (change > 0 && from < 0) unitGrid(bx, by, change);
    const slots = SLOTS[size];
    const bayCargo = span(cargo, b * 0.06, b * 0.06 + 0.45);
    const blockA = change > 0 && from < 0 ? 1 - change : 1;
    for (let s = 0; s < slots; s++) {
      const r = slotRect(L, b, size, s);
      const l = lv[lvOff + b * MAXS + s];
      if (l < 0 || s / slots >= bayCargo) {
        ctx.fillStyle = ink(0.07 * blockA);
      } else {
        ctx.globalAlpha = a * quiet;
        ctx.fillStyle = levelColor(l);
      }
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = quiet;
    }
  }
  ctx.globalAlpha = 1;
}

/** A task in flight: one unit while it travels, growing to its block's footprint by `grow`. */
export function drawTag(
  ctx: CanvasRenderingContext2D,
  L: Layout,
  x: number,
  y: number,
  size: number,
  level: number,
  grow = 0,
  alpha = 1,
  outline?: string,
  px = 1
) {
  if (alpha <= 0) return;
  const s = SIZES[size];
  const w = lerp(L.tag, s.w * L.pitch - 1, grow);
  const h = lerp(L.tag, s.h * L.pitch - 1, grow);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = levelColor(level);
  ctx.fillRect(x - w / 2, y - h / 2, w, h);
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = px;
    ctx.strokeRect(x - w / 2 - 1.5 * px, y - h / 2 - 1.5 * px, w + 3 * px, h + 3 * px);
  }
  ctx.globalAlpha = 1;
}

/** The streak behind a moving tag: the stretch it covered a moment ago, tapering. */
export function drawTrail(
  ctx: CanvasRenderingContext2D,
  path: Path,
  d0: number,
  d1: number,
  level: number,
  width: number,
  alpha = 1
) {
  const len = d1 - d0;
  if (len < 2 || alpha <= 0) return;
  ctx.strokeStyle = levelColor(level);
  ctx.lineCap = "butt";
  ctx.globalAlpha = 0.16 * alpha;
  ctx.lineWidth = width * 0.3;
  ctx.beginPath();
  path.trace(ctx, d0, d1);
  ctx.stroke();
  ctx.globalAlpha = 0.3 * alpha;
  ctx.lineWidth = width * 0.5;
  ctx.beginPath();
  path.trace(ctx, d0 + len * 0.55, d1);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/**
 * A task landing in its slot, k from 0 to 1: the block unfolds from its tag to
 * its footprint, then its registration frame closes in and fades.
 */
export function drawLanding(ctx: CanvasRenderingContext2D, L: Layout, r: Box, level: number, k: number, px = 1) {
  ctx.fillStyle = COLOR.paper;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = ink(0.07);
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const g = easeExpo(span(k, 0, 0.6));
  const w = lerp(Math.min(L.tag, r.w), r.w, g);
  const h = lerp(Math.min(L.tag, r.h), r.h, g);
  ctx.fillStyle = levelColor(level);
  ctx.fillRect(r.x + (r.w - w) / 2, r.y + (r.h - h) / 2, w, h);
  const fr = span(k, 0.15, 0.8);
  if (fr < 1) {
    const e = 2.5 * (1 - easeExpo(fr));
    ctx.strokeStyle = ink(0.42 * (1 - fr));
    ctx.lineWidth = px;
    ctx.strokeRect(r.x - e - 0.5 * px, r.y - e - 0.5 * px, r.w + 2 * e + px, r.h + 2 * e + px);
  }
}

/** The outline a task leaves behind for a beat when it is taken. */
export function drawGhost(ctx: CanvasRenderingContext2D, r: Box, color: string, k: number, px = 1, alpha = 1) {
  if (k >= 1) return;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.75 * (1 - easeOut(k)) * alpha;
  ctx.lineWidth = px;
  ctx.strokeRect(r.x + 0.5 * px, r.y + 0.5 * px, r.w - px, r.h - px);
  ctx.globalAlpha = 1;
}

/* -------------------------------------------------------------------------- */
/* Annotations, drawn in screen space over the plan                            */
/* -------------------------------------------------------------------------- */

/**
 * An engineering callout: a mark at the anchor, a leader to the elbow, a short
 * shoulder, then the text, which types itself in. `k` builds it (0–1); `side`
 * sends the shoulder right (1) or left (-1).
 */
export function drawCallout(
  ctx: CanvasRenderingContext2D,
  f: Fonts,
  text: string,
  ax: number,
  ay: number,
  ex: number,
  ey: number,
  k: number,
  alpha = 1,
  side: 1 | -1 = 1,
  small = false,
  maxX = Infinity
) {
  if (k <= 0 || alpha <= 0) return;
  ctx.font = `500 ${small ? 9.5 : 11}px ${f.mono}`;
  if (side > 0 && ex + 14 + ctx.measureText(text).width > maxX) {
    side = -1;
    ex = ax - (ex - ax);
  }
  ctx.globalAlpha = alpha;
  const lead = easeOut(span(k, 0, 0.4));
  const sh = easeOut(span(k, 0.3, 0.45));
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(lerp(ax, ex, lead), lerp(ay, ey, lead));
  if (sh > 0) ctx.lineTo(ex + side * 10 * sh, ey);
  // A paper edge first, so the leader reads where it crosses cargo.
  ctx.strokeStyle = COLOR.paper;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = ink(0.6);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = ink(0.85);
  ctx.fillRect(ax - 1.5, ay - 1.5, 3, 3);
  const n = Math.ceil(text.length * span(k, 0.4, 1));
  if (n > 0) {
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const full = ctx.measureText(text).width;
    const typed = text.slice(0, n);
    const tw = ctx.measureText(typed).width;
    // Right-hand notes type in from their left edge, like the rest.
    const x = side > 0 ? ex + 14 : ex - 14 - full;
    ctx.fillStyle = COLOR.paper;
    ctx.fillRect(x - 3, ey - 8, tw + 6, 16);
    ctx.fillStyle = ink(0.88);
    ctx.fillText(typed, x, ey + 0.5);
  }
  ctx.globalAlpha = 1;
}

/**
 * A dimension line with end ticks, growing out from the middle. `parts` name
 * its stretches: each label sits centred on its stretch, or beside the line
 * when the stretch is too short for it. `above` puts the labels over the line.
 */
export function drawDimension(
  ctx: CanvasRenderingContext2D,
  f: Fonts,
  x0: number,
  x1: number,
  y: number,
  ticks: number[],
  parts: string[],
  k: number,
  above = false,
  small = false
) {
  if (k <= 0) return;
  const g = easeExpo(k);
  const mid = (x0 + x1) / 2;
  const a = lerp(mid, x0, g);
  const b = lerp(mid, x1, g);
  ctx.strokeStyle = ink(0.6);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a, y);
  ctx.lineTo(b, y);
  for (const t of [x0, ...ticks, x1]) {
    if (t < a - 0.5 || t > b + 0.5) continue;
    ctx.moveTo(Math.round(t) + 0.5, y - 4);
    ctx.lineTo(Math.round(t) + 0.5, y + 4);
  }
  ctx.stroke();
  const tk = span(k, 0.35, 1);
  if (tk <= 0) return;
  ctx.font = `500 ${small ? 9.5 : 11}px ${f.mono}`;
  ctx.textAlign = "left";
  ctx.fillStyle = ink(0.85);
  const edges = [x0, ...ticks, x1];
  for (let i = 0; i < parts.length && i < edges.length - 1; i++) {
    const text = parts[i];
    const typed = text.slice(0, Math.ceil(text.length * tk));
    const full = ctx.measureText(text).width;
    const a = edges[i];
    const b = edges[i + 1];
    if (b - a >= full + 6) {
      ctx.textBaseline = above ? "bottom" : "top";
      ctx.fillText(typed, (a + b) / 2 - full / 2, above ? y - 7 : y + 7);
    } else {
      // Too short to hold its label: the label sits beside the line, outside it.
      ctx.textBaseline = "middle";
      ctx.fillText(typed, i === 0 ? a - 8 - full : b + 8, y + 0.5);
    }
  }
}

/**
 * A detail callout of one QXP frame: the 6-byte header (version, type,
 * length) typed in byte by byte, then the body as one box. `k` builds it.
 */
export function drawPacket(
  ctx: CanvasRenderingContext2D,
  wide: boolean,
  f: Fonts,
  x: number,
  y: number,
  title: string,
  body: string,
  typeLevel: number,
  k: number,
  alpha: number,
  boxAlpha = alpha
) {
  const { w, h } = packetSize(wide);
  if (boxAlpha > 0) {
    ctx.globalAlpha = boxAlpha;
    ctx.fillStyle = COLOR.paper;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = ink(0.6);
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.globalAlpha = 1;
  }
  if (alpha <= 0 || k <= 0) return;
  const cell = wide ? 18 : 12;
  const bodyW = cell * (wide ? 9 : 7);
  const pad = wide ? 12 : 9;
  ctx.globalAlpha = alpha;

  ctx.font = `600 ${wide ? 11 : 9.5}px ${f.mono}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = ink(0.9);
  ctx.fillText(title.slice(0, Math.ceil(title.length * span(k, 0, 0.3))), x + pad, y + (wide ? 18 : 15));

  const cy = y + (wide ? 28 : 22);
  for (let i = 0; i < 6; i++) {
    const bk = span(k, 0.12 + i * 0.05, 0.2 + i * 0.05);
    if (bk <= 0) continue;
    const s = (cell - 2) * easeExpo(bk);
    ctx.fillStyle = i === 0 ? COLOR.low : i === 1 ? levelColor(typeLevel) : COLOR.std;
    ctx.fillRect(x + pad + i * cell + (cell - 2 - s) / 2, cy + (cell - 2 - s) / 2, s, s);
  }
  const bx = x + pad + 6 * cell;
  const bk = easeExpo(span(k, 0.45, 0.65));
  if (bk > 0) {
    ctx.strokeStyle = ink(0.55);
    ctx.strokeRect(bx + 0.5, cy + 0.5, (bodyW - 3) * bk, cell - 3);
    ctx.font = `500 ${wide ? 11 : 9.5}px ${f.sans}`;
    ctx.fillStyle = ink(0.8);
    ctx.textBaseline = "middle";
    ctx.fillText(body.slice(0, Math.ceil(body.length * span(k, 0.55, 0.85))), bx + 6, cy + cell / 2 - 0.5);
  }

  // Bracket under the header bytes.
  const ck = span(k, 0.6, 1);
  if (ck > 0) {
    ctx.globalAlpha = alpha * ck;
    const ty = cy + cell + 3;
    ctx.strokeStyle = ink(0.45);
    ctx.beginPath();
    ctx.moveTo(x + pad + 0.5, ty);
    ctx.lineTo(x + pad + 0.5, ty + 4);
    ctx.lineTo(x + pad + 6 * cell - 2.5, ty + 4);
    ctx.lineTo(x + pad + 6 * cell - 2.5, ty);
    ctx.stroke();
    ctx.font = `500 ${wide ? 10 : 8.5}px ${f.mono}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = ink(0.6);
    ctx.fillText(wide ? "6 B: version, type, length" : "6 B header", x + pad, ty + (wide ? 17 : 15));
  }
  ctx.globalAlpha = 1;
}

export function packetSize(wide: boolean) {
  const cell = wide ? 18 : 12;
  return { w: (wide ? 12 : 9) * 2 + 6 * cell + cell * (wide ? 9 : 7), h: wide ? 76 : 62 };
}
