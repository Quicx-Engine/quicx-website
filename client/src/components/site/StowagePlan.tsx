"use client";

import { useEffect, useId, useRef } from "react";

/**
 * The hero's signature: the memory budget drawn as a ship's stowage plan.
 *
 * Each bay is one 16 KiB page of the budget, a grid of 128-byte units. apool
 * gives a page to one block size at a time, so a bay holds one size of task:
 * 128 slots of 128 B, 64 of 256 B, 32 of 512 B or 16 of 1 KiB. A page that
 * empties goes back to the pool and the bay shows free again.
 *
 * Idle traffic is an illustration. Holding "Load" submits faster than the
 * workers drain, and the plan then plays out Quicx's admission rule in value
 * mode: a new task takes a free slot of its size, or a free page; when there
 * is neither, it evicts the least valuable waiting task of the same size (the
 * freed block is proven to fit), but only one with a lower level; otherwise
 * it is refused with MSG_ERROR 0x01. Level 15 is never evicted. Workers take
 * the highest level first. The ship never grows: "asked the OS" stays 0 B.
 */

const COLS = 8;
const ROWS = 16;
const UNITS = COLS * ROWS; // 128 units of 128 B = one 16 KiB page

const SIZES = [
  { label: "128 B", w: 1, h: 1 },
  { label: "256 B", w: 2, h: 1 },
  { label: "512 B", w: 2, h: 2 },
  { label: "1 KiB", w: 4, h: 2 },
] as const;

const SLOTS = SIZES.map((s) => UNITS / (s.w * s.h));
const MAX_SLOTS = SLOTS[0];

const COLOR = {
  low: "#aebbc5",
  std: "#56789a",
  high: "#173c5e",
  top: "#ff5700",
  ink: "12, 34, 51",
  refused: "#c8321e",
};

export const VALUE_BANDS = [
  { label: "0–4", color: COLOR.low },
  { label: "5–9", color: COLOR.std },
  { label: "10–14", color: COLOR.high },
  { label: "15, never evicted", color: COLOR.top },
] as const;

function levelColor(level: number) {
  if (level >= 15) return COLOR.top;
  if (level >= 10) return COLOR.high;
  if (level >= 5) return COLOR.std;
  return COLOR.low;
}

// Traffic mixes (illustrated): block sizes and value levels.
const SIZE_MIX = [0.34, 0.34, 0.22, 0.1];
function pickSize(r: number) {
  let acc = 0;
  for (let i = 0; i < SIZE_MIX.length; i++) {
    acc += SIZE_MIX[i];
    if (r < acc) return i;
  }
  return SIZE_MIX.length - 1;
}
function pickLevel(r: number) {
  if (r < 0.22) return 1 + Math.floor((r / 0.22) * 4); // 1–4
  if (r < 0.74) return 8; // the default level
  if (r < 0.9) return 10 + Math.floor(((r - 0.74) / 0.16) * 5); // 10–14
  return 15; // one task in ten
}

const IDLE_RATE_PER_BAY = 5.5; // tasks per second, per bay shown
const IDLE_LIFE_MS = 3200; // mean time a task waits for its worker
const WORKER_RATE = 70; // tasks a second the workers take during a load
const LOAD_FILL_MS = 1600; // an empty plan fills in about this long
const DRAIN_MS = 2400; // a full plan drains in about this long
const IGNITE_MS = 260;
const GHOST_MS = 1100;
const BOUNCE_MS = 520;

type Bay = {
  size: number; // -1: a free page
  level: Int8Array; // -1: empty slot
  born: Float64Array;
  expiry: Float64Array; // idle tasks finish on their own; loaded ones wait
  stowedAt: Float64Array;
  rolledAt: Float64Array;
  used: number;
};

type Ghost = { x: number; y: number; w: number; h: number; color: string; t0: number };
type Bounce = { y: number; t0: number };

type Mode = "idle" | "load" | "drain";

function newBay(): Bay {
  return {
    size: -1,
    level: new Int8Array(MAX_SLOTS).fill(-1),
    born: new Float64Array(MAX_SLOTS),
    expiry: new Float64Array(MAX_SLOTS),
    stowedAt: new Float64Array(MAX_SLOTS).fill(-1e9),
    rolledAt: new Float64Array(MAX_SLOTS).fill(-1e9),
    used: 0,
  };
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fmt = new Intl.NumberFormat("en-US");

export function StowagePlan() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const buttonLabelRef = useRef<HTMLSpanElement>(null);
  const pagesRef = useRef<HTMLSpanElement>(null);
  const rolledRef = useRef<HTMLElement>(null);
  const refusedRef = useRef<HTMLElement>(null);
  const announceRef = useRef<HTMLParagraphElement>(null);
  const hintId = useId();

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const button = buttonRef.current;
    if (!wrap || !canvas || !button) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rand = rng(20260402);
    const rootStyle = getComputedStyle(document.documentElement);
    const mono = rootStyle.getPropertyValue("--font-jetbrains-mono").trim() || "ui-monospace, monospace";

    // Geometry, recomputed on resize.
    let width = 0;
    let height = 0;
    let pitch = 7;
    let bayW = 0;
    let bayH = 0;
    let bayGap = 12;
    let x0 = 0;
    let bayTop = 18;
    let deckY = 0;
    let keelY = 0;
    let laneY = 0;
    let houseX = 0;
    let bays: Bay[] = [];

    let mode: Mode = "idle";
    let holding = false;
    let last = 0;
    let raf = 0;
    let visible = true;
    let arriveDebt = 0;
    let workDebt = 0;
    let stowed = 0;
    let rolled = 0;
    let refused = 0;
    let loadRolled = 0;
    let loadRefused = 0;
    let loadSent = 0;
    let lastReadout = 0;
    const ghosts: Ghost[] = [];
    // The bridge log: the last tasks the workers finished, in their colours.
    const DONE_LOG = 120;
    const doneLog: number[] = [];
    const logDone = (level: number) => {
      doneLog.push(level);
      if (doneLog.length > DONE_LOG) doneLog.shift();
    };
    const bounces: Bounce[] = [];

    const capacity = () => bays.length * (MAX_SLOTS / 2); // a typical mix, for rates

    const layout = () => {
      const w = wrap.clientWidth;
      if (w === 0) return;
      width = w;
      pitch = w >= 1000 ? 7 : w >= 640 ? 6 : 5;
      bayGap = w >= 640 ? 12 : 8;
      bayW = COLS * pitch - 1;
      bayH = ROWS * pitch - 1;
      const houseW = Math.round(bayW * 0.9);
      const bow = Math.round(bayW * 0.9);
      const room = w - bow - houseW - bayGap * 2;
      const n = Math.max(4, Math.min(22, Math.floor((room + bayGap) / (bayW + bayGap))));
      const used = bow + n * bayW + (n - 1) * bayGap + bayGap * 2 + houseW;
      x0 = Math.round((w - used) / 2) + bow;
      houseX = x0 + n * (bayW + bayGap) + bayGap;
      bayTop = 18;
      deckY = bayTop + bayH + 5;
      keelY = deckY + 30;
      laneY = keelY + 16;
      height = laneY + 12;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Keep what fits; the plan re-counts its bays, it never stretches one.
      const next: Bay[] = [];
      for (let i = 0; i < n; i++) next.push(bays[i] ?? newBay());
      bays = next;
      stowed = bays.reduce((a, b) => a + b.used, 0);
      if (pagesRef.current) {
        pagesRef.current.textContent = `8 MiB budget · ${n} of 512 pages · illustrated`;
      }
    };

    const slotRect = (bayIndex: number, size: number, slot: number) => {
      const s = SIZES[size];
      const perRow = COLS / s.w;
      const col = (slot % perRow) * s.w;
      const row = Math.floor(slot / perRow) * s.h;
      const x = x0 + bayIndex * (bayW + bayGap) + col * pitch;
      // Stow from the bottom tier up, like a real bay.
      const y = bayTop + bayH - (row + s.h) * pitch + 1;
      return { x, y, w: s.w * pitch - 1, h: s.h * pitch - 1 };
    };

    const stowInto = (b: number, slot: number, level: number, now: number, held: boolean) => {
      const bay = bays[b];
      bay.level[slot] = level;
      bay.born[slot] = now;
      bay.stowedAt[slot] = now;
      bay.expiry[slot] = held ? Number.POSITIVE_INFINITY : now + (0.4 + rand() * 1.2) * IDLE_LIFE_MS;
      bay.used++;
      stowed++;
    };

    const freeSlot = (b: number, slot: number) => {
      const bay = bays[b];
      logDone(bay.level[slot]);
      bay.level[slot] = -1;
      bay.used--;
      stowed--;
      if (bay.used === 0) bay.size = -1; // the page goes back to the pool
    };

    // The admission rule, in value mode.
    const submit = (size: number, level: number, now: number, held: boolean) => {
      const slots = SLOTS[size];
      // 1. A free slot of this size.
      for (let b = 0; b < bays.length; b++) {
        const bay = bays[b];
        if (bay.size !== size || bay.used >= slots) continue;
        for (let k = 0; k < slots; k++) {
          if (bay.level[k] < 0) {
            stowInto(b, k, level, now, held);
            return "stowed";
          }
        }
      }
      // 2. A free page.
      for (let b = 0; b < bays.length; b++) {
        if (bays[b].size === -1) {
          bays[b].size = size;
          stowInto(b, 0, level, now, held);
          return "stowed";
        }
      }
      // 3. Roll the least valuable waiting task of the same size, if lower.
      let vb = -1;
      let vk = -1;
      let vl = level;
      let vborn = Infinity;
      for (let b = 0; b < bays.length; b++) {
        const bay = bays[b];
        if (bay.size !== size) continue;
        for (let k = 0; k < slots; k++) {
          const l = bay.level[k];
          if (l < 0 || l >= 15) continue;
          if (l < vl || (l === vl && vb >= 0 && l < level && bay.born[k] < vborn)) {
            vb = b;
            vk = k;
            vl = l;
            vborn = bay.born[k];
          }
        }
      }
      if (vb >= 0 && vl < level) {
        const r = slotRect(vb, size, vk);
        if (!reduce && ghosts.length < 28) ghosts.push({ ...r, color: levelColor(vl), t0: now });
        bays[vb].rolledAt[vk] = now;
        bays[vb].level[vk] = -1;
        bays[vb].used--;
        stowed--;
        stowInto(vb, vk, level, now, held);
        rolled++;
        return "rolled";
      }
      // 4. Refused: MSG_ERROR 0x01, the ship does not grow.
      refused++;
      if (!reduce && bounces.length < 24) bounces.push({ y: bayTop + rand() * bayH, t0: now });
      return "refused";
    };

    // Workers take the highest level first, oldest first within a level.
    const work = () => {
      let bb = -1;
      let bk = -1;
      let bl = -1;
      let bborn = Infinity;
      for (let b = 0; b < bays.length; b++) {
        const bay = bays[b];
        if (bay.size < 0) continue;
        const slots = SLOTS[bay.size];
        for (let k = 0; k < slots; k++) {
          const l = bay.level[k];
          if (l < 0) continue;
          if (l > bl || (l === bl && bay.born[k] < bborn)) {
            bb = b;
            bk = k;
            bl = l;
            bborn = bay.born[k];
          }
        }
      }
      if (bb < 0) return false;
      freeSlot(bb, bk);
      return true;
    };

    const seed = (now: number) => {
      // A believable idle moment, drawn at once (first paint, reduced motion).
      const n = Math.round(bays.length * IDLE_RATE_PER_BAY * IDLE_LIFE_MS * 0.001);
      for (let i = 0; i < n; i++) submit(pickSize(rand()), pickLevel(rand()), now, false);
      for (const bay of bays) bay.stowedAt.fill(-1e9);
      for (let i = 0; i < 40; i++) logDone(pickLevel(rand()));
    };

    const roundRect = (x: number, y: number, w: number, h: number) => {
      ctx.fillRect(x, y, w, h);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.textBaseline = "alphabetic";

      // Bay numbers, odd like a real plan: 01, 03, 05 ...
      ctx.font = `500 10px ${mono}`;
      ctx.fillStyle = `rgba(${COLOR.ink}, 0.55)`;
      ctx.textAlign = "center";
      for (let b = 0; b < bays.length; b++) {
        const x = x0 + b * (bayW + bayGap) + bayW / 2;
        ctx.fillText(String(b * 2 + 1).padStart(2, "0"), x, 11);
      }

      for (let b = 0; b < bays.length; b++) {
        const bay = bays[b];
        const bx = x0 + b * (bayW + bayGap);
        // Bay frame.
        ctx.strokeStyle = `rgba(${COLOR.ink}, ${bay.size < 0 ? 0.16 : 0.3})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(bx - 1.5, bayTop - 1.5, bayW + 3, bayH + 3);
        if (bay.size < 0) {
          // A free page: its units, empty.
          ctx.fillStyle = `rgba(${COLOR.ink}, 0.035)`;
          for (let r = 0; r < ROWS; r++)
            for (let c = 0; c < COLS; c++) roundRect(bx + c * pitch, bayTop + r * pitch, pitch - 1, pitch - 1);
          continue;
        }
        const slots = SLOTS[bay.size];
        for (let k = 0; k < slots; k++) {
          const r = slotRect(b, bay.size, k);
          const l = bay.level[k];
          if (l < 0) {
            ctx.fillStyle = `rgba(${COLOR.ink}, 0.07)`;
            roundRect(r.x, r.y, r.w, r.h);
            continue;
          }
          const age = now - bay.stowedAt[k];
          ctx.fillStyle = levelColor(l);
          if (age < IGNITE_MS && !reduce) {
            const t = age / IGNITE_MS;
            ctx.globalAlpha = 0.35 + 0.65 * t;
            roundRect(r.x, r.y, r.w, r.h);
            ctx.globalAlpha = 1;
          } else {
            roundRect(r.x, r.y, r.w, r.h);
          }
          // A slot that just rolled a task is outlined for a beat.
          const sinceRoll = now - bay.rolledAt[k];
          if (sinceRoll < 420 && !reduce) {
            ctx.strokeStyle = COLOR.refused;
            ctx.globalAlpha = 0.7 * (1 - sinceRoll / 420);
            ctx.strokeRect(r.x - 0.5, r.y - 0.5, r.w + 1, r.h + 1);
            ctx.globalAlpha = 1;
          }
        }
      }

      // Hull: deck line, bow, keel, stern, and the bridge house aft.
      const bowX = x0 - Math.round(bayW * 0.9);
      const sternX = houseX + Math.round(bayW * 0.9);
      ctx.strokeStyle = `rgba(${COLOR.ink}, 0.75)`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(bowX, deckY - 10);
      ctx.lineTo(bowX + 6, deckY);
      ctx.lineTo(sternX, deckY);
      ctx.lineTo(sternX, keelY - 8);
      ctx.quadraticCurveTo(sternX, keelY, sternX - 10, keelY);
      ctx.lineTo(bowX + 34, keelY);
      ctx.quadraticCurveTo(bowX + 12, keelY, bowX, deckY - 10);
      ctx.stroke();
      // Waterline.
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = `rgba(${COLOR.ink}, 0.28)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bowX + 4, deckY + 18);
      ctx.lineTo(sternX, deckY + 18);
      ctx.stroke();
      ctx.setLineDash([]);
      // Bridge house.
      const houseW = sternX - houseX;
      const houseH = Math.round(bayH * 0.62);
      ctx.strokeStyle = `rgba(${COLOR.ink}, 0.75)`;
      ctx.lineWidth = 1.25;
      ctx.strokeRect(houseX + 0.5, deckY - houseH + 0.5, houseW - 1, houseH);
      // The bridge log, filled from the deck up: finished work, highest levels
      // first, so under load it runs orange while the next-sailing lane does not.
      const tagS = Math.max(3, pitch - 3);
      const tagP = tagS + 1;
      const logCols = Math.max(1, Math.floor((houseW - 6) / tagP));
      const logRows = Math.max(1, Math.floor((houseH - 6) / tagP));
      const shown = Math.min(doneLog.length, logCols * logRows);
      const lx = houseX + Math.round((houseW - logCols * tagP + 1) / 2);
      for (let i = 0; i < shown; i++) {
        const level = doneLog[doneLog.length - shown + i];
        const c = i % logCols;
        const r = Math.floor(i / logCols);
        ctx.fillStyle = levelColor(level);
        ctx.fillRect(lx + c * tagP, deckY - 3 - (r + 1) * tagP + 1, tagS, tagS);
      }

      // Hold markings: each bay's block size, or free.
      ctx.font = `500 9.5px ${mono}`;
      ctx.textAlign = "center";
      for (let b = 0; b < bays.length; b++) {
        const bay = bays[b];
        const x = x0 + b * (bayW + bayGap) + bayW / 2;
        ctx.fillStyle = bay.size < 0 ? `rgba(${COLOR.ink}, 0.38)` : `rgba(${COLOR.ink}, 0.78)`;
        ctx.fillText(bay.size < 0 ? "free" : SIZES[bay.size].label, x, deckY + 13);
      }
      ctx.fillStyle = `rgba(${COLOR.ink}, 0.78)`;
      ctx.fillText("done", houseX + (sternX - houseX) / 2, deckY + 13);

      // The next-sailing lane, where rolled tasks go.
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = `rgba(${COLOR.ink}, 0.22)`;
      ctx.beginPath();
      ctx.moveTo(bowX, laneY);
      ctx.lineTo(width, laneY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `500 10px ${mono}`;
      ctx.textAlign = "right";
      ctx.fillStyle = `rgba(${COLOR.ink}, 0.5)`;
      ctx.fillText("evicted →", width - 2, laneY - 4);

      // Rolled tasks: lifted out of the bay as a tag, down to the lane, away aft.
      const tag = Math.max(3, pitch - 2);
      for (let i = ghosts.length - 1; i >= 0; i--) {
        const g = ghosts[i];
        const t = (now - g.t0) / GHOST_MS;
        if (t >= 1) {
          ghosts.splice(i, 1);
          continue;
        }
        const drop = Math.min(1, t / 0.3);
        const ease = 1 - Math.pow(1 - drop, 3);
        const cx = g.x + g.w / 2;
        const y = g.y + g.h / 2 + (laneY - g.y - g.h / 2) * ease - tag / 2;
        const slide = t > 0.3 ? (t - 0.3) / 0.7 : 0;
        const x = cx + (width - 8 - cx) * slide * slide - tag / 2;
        ctx.globalAlpha = t < 0.3 ? 0.5 : t > 0.8 ? (1 - (t - 0.8) / 0.2) * 0.9 : 0.9;
        ctx.fillStyle = g.color;
        ctx.fillRect(x, y, tag, tag);
        ctx.globalAlpha = 1;
      }

      // Refused submits bounce off the bow.
      for (let i = bounces.length - 1; i >= 0; i--) {
        const r = bounces[i];
        const t = (now - r.t0) / BOUNCE_MS;
        if (t >= 1) {
          bounces.splice(i, 1);
          continue;
        }
        const x = bowX - 4 - t * 22;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = COLOR.refused;
        ctx.fillRect(x, r.y, 5, 2);
        ctx.globalAlpha = 1;
      }
    };

    const setText = (el: HTMLElement | null, text: string) => {
      if (el && el.textContent !== text) el.textContent = text;
    };
    const readouts = (now: number, force = false) => {
      if (!force && now - lastReadout < 90) return;
      lastReadout = now;
      setText(rolledRef.current, fmt.format(rolled));
      setText(refusedRef.current, fmt.format(refused));
      refusedRef.current?.toggleAttribute("data-on", refused > 0);
    };

    const step = (now: number) => {
      raf = 0;
      const dt = Math.min(64, now - last);
      last = now;

      if (mode === "idle") {
        arriveDebt += (bays.length * IDLE_RATE_PER_BAY * dt) / 1000;
        while (arriveDebt >= 1) {
          arriveDebt -= 1;
          submit(pickSize(rand()), pickLevel(rand()), now, false);
        }
        for (let b = 0; b < bays.length; b++) {
          const bay = bays[b];
          if (bay.size < 0) continue;
          for (let k = 0; k < SLOTS[bay.size]; k++) {
            if (bay.level[k] >= 0 && bay.expiry[k] <= now) freeSlot(b, k);
          }
        }
      } else if (mode === "load") {
        arriveDebt += (capacity() / LOAD_FILL_MS) * dt;
        while (arriveDebt >= 1) {
          arriveDebt -= 1;
          loadSent++;
          const res = submit(pickSize(rand()), pickLevel(rand()), now, true);
          if (res === "rolled") loadRolled++;
          if (res === "refused") loadRefused++;
        }
        workDebt += (WORKER_RATE * dt) / 1000;
        while (workDebt >= 1) {
          workDebt -= 1;
          work();
        }
      } else {
        workDebt += (Math.max(capacity(), stowed) / DRAIN_MS) * dt;
        while (workDebt >= 1) {
          workDebt -= 1;
          if (!work()) break;
        }
        if (stowed === 0) {
          mode = "idle";
          workDebt = 0;
          arriveDebt = 0;
        }
      }

      readouts(now);
      draw(now);
      if (visible && !(reduce && mode === "idle")) raf = requestAnimationFrame(step);
    };

    const start = () => {
      if (raf || !visible) return;
      if (reduce && mode === "idle") return;
      last = performance.now();
      raf = requestAnimationFrame(step);
    };

    const setHolding = (on: boolean) => {
      holding = on;
      button.toggleAttribute("data-on", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
      setText(buttonLabelRef.current, on ? "Loading" : "Hold to load");
    };

    const beginLoad = () => {
      if (holding) return;
      if (mode !== "load") {
        mode = "load";
        loadSent = 0;
        loadRolled = 0;
        loadRefused = 0;
        // Tasks already aboard now wait for the workers like the load does.
        for (const bay of bays) bay.expiry.fill(Number.POSITIVE_INFINITY);
      }
      setHolding(true);
      start();
    };

    const endLoad = () => {
      if (!holding) return;
      setHolding(false);
      if (mode === "load") {
        mode = "drain";
        workDebt = 0;
        if (announceRef.current) {
          announceRef.current.textContent = `Submitted ${fmt.format(loadSent)} tasks: ${fmt.format(
            loadRolled
          )} evicted a less valuable task, ${fmt.format(loadRefused)} refused. The budget did not grow.`;
        }
      }
      start();
    };

    layout();
    seed(performance.now());
    readouts(performance.now(), true);
    draw(performance.now());
    start();

    const ro = new ResizeObserver(() => {
      if (wrap.clientWidth === width) return;
      layout();
      draw(performance.now());
    });
    ro.observe(wrap);

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting && !document.hidden;
        if (visible) start();
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);

    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) start();
      else endLoad();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      button.setPointerCapture(e.pointerId);
      beginLoad();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      if (!e.repeat) beginLoad();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter") return;
      e.preventDefault();
      endLoad();
    };
    const preventMenu = (e: Event) => e.preventDefault();

    button.addEventListener("pointerdown", onDown);
    button.addEventListener("pointerup", endLoad);
    button.addEventListener("pointercancel", endLoad);
    button.addEventListener("lostpointercapture", endLoad);
    button.addEventListener("contextmenu", preventMenu);
    button.addEventListener("keydown", onKeyDown);
    button.addEventListener("keyup", onKeyUp);
    button.addEventListener("blur", endLoad);
    window.addEventListener("blur", endLoad);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      button.removeEventListener("pointerdown", onDown);
      button.removeEventListener("pointerup", endLoad);
      button.removeEventListener("pointercancel", endLoad);
      button.removeEventListener("lostpointercapture", endLoad);
      button.removeEventListener("contextmenu", preventMenu);
      button.removeEventListener("keydown", onKeyDown);
      button.removeEventListener("keyup", onKeyUp);
      button.removeEventListener("blur", endLoad);
      window.removeEventListener("blur", endLoad);
    };
  }, []);

  return (
    <figure className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-quicx-line px-4 py-3 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-[15px] font-semibold text-quicx-text">Stowage plan</span>
          <span ref={pagesRef} className="font-mono text-[12px] text-quicx-dim">
            8 MiB budget · illustrated
          </span>
        </div>
        <ul aria-label="Value level" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-quicx-muted">
          <li className="text-quicx-dim">Value level</li>
          {VALUE_BANDS.map((v) => (
            <li key={v.label} className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5" style={{ background: v.color }} />
              {v.label}
            </li>
          ))}
        </ul>
      </div>

      <div ref={wrapRef} className="px-3 pb-2 pt-4 sm:px-6">
        <canvas ref={canvasRef} aria-hidden className="block w-full select-none" style={{ height: 190 }} />
      </div>

      <div className="grid grid-cols-1 items-center gap-x-6 gap-y-4 border-t border-quicx-line px-4 py-4 sm:px-6 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
        <button
          ref={buttonRef}
          type="button"
          aria-pressed="false"
          aria-describedby={hintId}
          className="group inline-flex h-10 w-fit select-none items-center gap-2.5 rounded-[3px] bg-quicx-well px-4 font-control text-[15px] text-white transition-colors hover:bg-[#173c5e] data-[on]:bg-quicx-orange data-[on]:text-quicx-on-orange [touch-action:none] [-webkit-touch-callout:none]"
        >
          <span aria-hidden className="size-2 bg-quicx-orange group-data-[on]:bg-quicx-on-orange" />
          <span ref={buttonLabelRef}>Hold to load</span>
        </button>
        <p id={hintId} className="sr-only max-w-[46ch] text-[13px] leading-snug text-quicx-muted sm:not-sr-only">
          Submit faster than the workers drain. Less valuable tasks get evicted; level 15 stays
          aboard.
        </p>
        <dl className="grid grid-cols-3 gap-x-6 font-mono text-[12px] tabular-nums">
          <div>
            <dt className="font-sans text-[12px] text-quicx-dim">Evicted</dt>
            <dd ref={rolledRef} className="text-[15px] text-quicx-text">0</dd>
          </div>
          <div>
            <dt className="font-sans text-[12px] text-quicx-dim">Refused</dt>
            <dd ref={refusedRef} className="text-[15px] text-quicx-text data-[on]:text-[#c8321e]">0</dd>
          </div>
          <div>
            <dt className="font-sans text-[12px] text-quicx-dim">Asked the OS</dt>
            <dd className="text-[15px] text-quicx-orange-bright">0 B</dd>
          </div>
        </dl>
      </div>
      <p ref={announceRef} role="status" aria-live="polite" className="sr-only" />
    </figure>
  );
}
