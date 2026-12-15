---
name: Quicx
description: A task queue that knows its own memory to the byte, drawn as the stowage plan of a ship of fixed capacity.
colors:
  plan-paper: "#f2f5f7"
  sheet-white: "#ffffff"
  sheet-tint: "#e6ecf0"
  hull-navy: "#0c2233"
  body-navy: "#263f53"
  muted-navy: "#445d71"
  dim-navy: "#56697a"
  hairline: "rgba(12, 34, 51, 0.11)"
  hairline-strong: "rgba(12, 34, 51, 0.24)"
  value-low-steel: "#aebbc5"
  value-std-slate: "#56789a"
  value-high-deep: "#173c5e"
  quicx-orange: "#ff5700"
  quicx-orange-text: "#c23c00"
  quicx-orange-deep: "#c94401"
  refused-red: "#c8321e"
  ink-ground: "#0c2233"
  ink-raised: "#10293e"
  ink-raised-2: "#173550"
  ink-well: "#0a1d2c"
  ink-text: "#eef3f7"
  ink-body: "#c9d5de"
  ink-muted: "#a6b6c3"
  ink-dim: "#8a9cab"
  ink-orange-text: "#ff7a33"
typography:
  display:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.5rem, 5.4vw, 4.5rem)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.022em"
  headline:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2rem, 3.7vw, 3.125rem)"
    fontWeight: 600
    lineHeight: 1.02
    letterSpacing: "-0.022em"
  title:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.25
  lede:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.55
  figure:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.65
  label:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: "20px"
    letterSpacing: "0.005em"
  control:
    fontFamily: "Barlow, ui-sans-serif, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    letterSpacing: "0.005em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace"
    fontSize: "12px"
    fontWeight: 400
    fontFeature: "\"tnum\", \"zero\", \"calt\" 0"
rounded:
  sm: "2px"
  md: "3px"
  xl: "4px"
spacing:
  unit: "8px"
  gutter-mobile: "20px"
  gutter-tablet: "32px"
  gutter-desktop: "40px"
  section: "80px"
  section-lg: "112px"
components:
  button-primary:
    backgroundColor: "{colors.quicx-orange}"
    textColor: "{colors.hull-navy}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "0 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.quicx-orange-text}"
  button-primary-active:
    backgroundColor: "{colors.quicx-orange-deep}"
  button-secondary:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.hull-navy}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "0 20px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.sheet-tint}"
  button-ink:
    backgroundColor: "{colors.hull-navy}"
    textColor: "{colors.sheet-white}"
    typography: "{typography.control}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-ink-hover:
    backgroundColor: "{colors.value-high-deep}"
  install-command:
    backgroundColor: "{colors.ink-ground}"
    textColor: "{colors.ink-text}"
    typography: "{typography.mono}"
    rounded: "{rounded.md}"
    padding: "6px 6px 6px 16px"
  sheet-header-strip:
    backgroundColor: "{colors.sheet-white}"
    textColor: "{colors.hull-navy}"
    padding: "12px 24px"
  code-block:
    backgroundColor: "{colors.ink-well}"
    textColor: "{colors.ink-text}"
    typography: "{typography.mono}"
    rounded: "{rounded.md}"
    padding: "16px"
---

# Design System: Quicx

## Overview

**Creative North Star: "The Stowage Plan"**

The 8 MiB budget is a ship of fixed capacity and the site is its stowage plan. Every slot is accounted for, tasks are stowed by size and value, and when the ship is full the lowest-value task that fits is evicted to the lane below the hull while level 15 stays aboard. The home page is a scroll-driven walk through that ship: one drawing of the daemon stays pinned while the chapters follow a task from submit to done. The page reads as a set of drawing sheets laid on cool plan paper: white sheets ruled in hull-navy hairlines, titled by a header strip, numbered like bays, and dimensioned with their measured figures.

Density is that of a datasheet, not a poster. Colour carries meaning (a value ramp) rather than decoration, and the one warm colour is rationed. Terminals, code and instruments sit in navy ink panels, the hull under the plan. Everything is flat, square-cornered and drawn with 1px lines; nothing glows, blurs or floats.

**Key Characteristics:**
- Plan-paper ground with white drawing sheets, framed and ruled by navy hairlines.
- One colour system: the value ramp, steel to slate to deep blue to Quicx orange.
- Barlow in sentence case for every voice; JetBrains Mono only for codes, bay numbers and measurements.
- 3px corners, shared-border ruled cells, header strips with mono meta.
- Navy `.ink` scope for terminals, code, instruments and the closing band.
- Motion ignites and settles; reduced motion shows the finished picture.

## Colors

A cool, near-monochrome navy-on-paper palette whose only hues are the steps of the cargo value ramp.

### Primary
- **Quicx Orange** (quicx-orange): level 15, the work that is never evicted, and the one primary action on a screen. Text set on it is hull navy, never white. Its text-safe shade on light paper is **Burnt Orange** (quicx-orange-text, 4.5:1 on white); inside `.ink` the text shade lifts to **Ember** (ink-orange-text).

### Secondary (the value ramp)
- **Steel** (value-low-steel): levels 0 to 4.
- **Slate** (value-std-slate): levels 5 to 9, the default level 8; also the comparison bar in tables.
- **Deep Blue** (value-high-deep): levels 10 to 14; Quicx's own bar in a measured comparison; hover of navy buttons.
- **Refused Red** (refused-red): a task refused, a slot that just evicted a task, a measured result that failed (a burst below 100 %). A signal, never a fill for decoration.

### Neutral
- **Plan Paper** (plan-paper): the page ground and the header.
- **Sheet White** (sheet-white): drawing sheets, tables, cards.
- **Sheet Tint** (sheet-tint): secondary fills, reference rows, hover of secondary controls.
- **Hull Navy** (hull-navy): headings, primary text, the ink ground, and every hairline (as 11 % and 24 % alpha).
- **Body / Muted / Dim Navy** (body-navy, muted-navy, dim-navy): reading text, supporting text, captions and meta.
- **Ink set** (ink-ground, ink-raised, ink-raised-2, ink-well, ink-text, ink-body, ink-muted, ink-dim): the same roles flipped for navy panels.
- **Docs callouts** use quiet tinted frames (5 % fill, 25 % border) in a note blue (#2f6c99), tip green (#1f7a52) and warning amber (#a86a00); the performance callout uses orange. These live only in the docs.

### Named Rules
**The Value Ramp Rule.** Colour on a plan means value level. Steel, slate, deep blue and orange are cargo colours; do not reuse them as decorative accents or category colours.

**The Orange Law.** Orange is spent only on: level-15 cargo, the primary action (one per view), the install copy control, the held "Loading" state, signal states such as "0 B asked the OS", the focus ring, the caret and text selection. Links are navy with a navy underline that turns orange on hover; headings are never orange.

**The Ink Scope Rule.** A navy panel is made by adding the `ink` class, which flips every surface and text token to its on-navy value. Ink is for terminals, the install command, code blocks, the docs daemon diagram and the closing call-to-action band. Prose sections, tables and the plan itself stay on paper.

## Typography

**Display Font:** Barlow (with ui-sans-serif, system-ui)
**Body Font:** Barlow
**Label/Mono Font:** JetBrains Mono (with ui-monospace, SFMono-Regular), tabular and slashed-zero, ligatures off

**Character:** an engineering grotesk in the DIN tradition of plans and markings, set in sentence case and tight at display sizes, paired with a plain mono that only ever speaks in codes and numbers.

### Hierarchy
- **Display** (600, clamp 2.5rem to 4.5rem, 1.02, -0.022em, balanced): the hero h1 only, max 16ch. The closing band uses the same voice at clamp 2.25rem to 3.75rem.
- **Headline** (600, clamp 2rem to 3.125rem, 1.02): section heads, max 22ch, one colour throughout.
- **Title** (600, 18px): station and card titles. Sheet titles in header strips are 600 at 14px.
- **Body** (400, 15px, 1.65): reading text, 44 to 70ch. Ledes run 17 to 19px at 1.55 to 1.65; docs prose 15px at 1.7.
- **Label** (500, 13px, 20px line, 0.005em, sentence case): table heads, legends, field labels and docs sidebar groups. Never stacked above a heading.
- **Control** (600, 14 to 15px): buttons and acting links.
- **Mono** (400, 11.5 to 13.5px): command lines, protocol codes (MSG_TASK), bay numbers, block sizes, sheet meta, counters, table figures.
- **Figures** (Barlow 600, 22 to 26px, -0.02em, tabular, unit at 13px/500 dim): measured readouts.

### Named Rules
**The Sentence Case Rule.** No uppercase and no letter-spaced caps anywhere; the label voice is sentence case despite its class name.

**The Mono Is Data Rule.** JetBrains Mono appears only where the text is a code, a bay number or a measurement. Never for headings, labels or prose.

## Layout

A 1280px container with 20 / 32 / 40px gutters (mobile, tablet, desktop); the tour alone widens to 1520px. Sections are separated by a full-width hairline and padded 80px, rising to 112px on large screens (the measured section 96 / 128px). Section heads are a 12-column split: heading in 7 columns, the argument beside it in 5, bottom-aligned. One 8px square unit governs the plan: bay slots, the hero's faint plan grid (`plan-grid`, 4.5 % navy lines) and spacing snap to it.

Ruled sheets reflow by changing their cell count, not their style; counters go 4 then 2 columns below 420px. The header is 64px and sticky.

The tour is a two-column grid from 1024px: chapter text in 5 parts, the stage in 8. The stage pins 20px under the header at the full viewport height less 40px; each chapter is about one viewport tall and inactive chapters sit at 30 % opacity. Below 1024px the stage sticks under the header at min(48svh, 420px) (min(54svh, 580px) from 768px) and the chapters scroll beneath it at full opacity.

## Elevation & Depth

Flat by default; depth comes from paper versus white sheet versus navy ink, and from hairlines. The only shadow is a long, soft navy drop under a principal drawing sheet, so it reads as a sheet lying on the paper.

### Shadow Vocabulary
- **Sheet lift** (`box-shadow: 0 1px 0 rgba(12,34,51,0.04), 0 24px 48px -32px rgba(12,34,51,0.28)`): the tour stage and the sandbox sheet. Not for cards, buttons or panels.
- **Overlay** (`box-shadow: 0 24px 60px -12px rgba(12,34,51,0.35)`): the docs search dialog.

### Named Rules
**The Paper Rule.** No glass, no backdrop blur, no gradients, no glows. Bars on the paper (header, topbars) are solid plan paper with a hairline under them.

## Shapes

Square corners: 3px for buttons, sheets' controls, code blocks and panels; 2px for nested controls (the copy button inside the command); 4px is the ceiling. Drawing sheets themselves are square-edged. Borders are 1px: `hairline` between cells, `hairline-strong` for a sheet's outer frame and a table's head rule. Cells share borders (a left or top rule on the second cell, never a gap between boxed cards). Legend swatches and bay slots are square; round dots appear only as status markers.

## Components

### Buttons
- **Shape:** squared (3px), 44px tall (36px small).
- **Primary:** Quicx orange with hull-navy text, 20px side padding; hover deepens to burnt orange on paper (Ember inside ink), active presses to the deep orange. One per view.
- **Secondary:** white with a strong hairline and navy text; hover tints to sheet tint.
- **Ink:** hull navy with white text, hover deep blue; used for the plan's hold-to-load control, which turns orange while held.
- **Arrow:** a 15px arrow nudges 2px right on hover. Focus is a 2px orange ring offset 3px.

### Text links
Navy control text with a 30 % navy underline offset 5px; the underline turns orange on hover, followed by the arrow.

### Install command
An ink bar in mono: a dim `$`, the command (wraps at a space, never clipped), and a copy control at the right. On the page's primary placement the copy control is orange; in the hero it is icon-only. The check mark draws itself on copy.

### Drawing sheet with header strip
A white sheet framed in a strong hairline. Its first row is a header strip: a 14px semibold title at the left and mono meta at the right in dim navy (for example "8 MiB budget · 512 pages of 16 KiB"), separated from the body by a hairline. Used by the tour stage and the sandbox plan.

### Tour chapter
A Headline (sentence, ends with a full stop), an 18px body paragraph at 44ch, at most one figure, and one text link into the docs. Figures are two ruled cells sharing a border (Barlow 26px figure over a 13px dim unit) or, for the admission chapter, three inline bars. No kicker, no step number above the heading: the stage header carries the position ("3 / 7 · Stow").

### Tables
Label-voice heads in dim navy over a strong rule; rows separated by hairlines; figures in tabular mono, right-aligned; inline bars 12px tall on a 6 % navy track, deep blue for Quicx and slate for the comparison.

### Code blocks (docs)
Ink panels on the well colour with a mono title strip (file or shell, with a terminal glyph for sessions) and a copy control; prompts are dimmed so the command reads first. Inline code is a 4.5 % navy chip with a hairline.

### Callouts (docs)
Max 70ch, 3px, a tinted frame, an icon and a label-voice name (Note, Tip, Heads up, Performance) in the variant's colour, body in body navy.

### Navigation
Solid plan-paper header with the ink logo, 14px muted links that darken on hover, and a small primary button. Docs sidebar groups use the label voice; the active page is marked by a small navy square.

### Architecture tour (signature)
The home page's first section. A pinned drawing sheet titled "Inside the daemon", with the value legend in its header strip, a hairline progress track under it (one segment per chapter, filling in hull navy as the reader scrolls through the chapter), and three mono counters in its footer (stowed, evicted, asked the OS in orange "0 B"). The stage does not draw refusals. The canvas draws the daemon as a ship: producers to the left feeding a gate at the bow (a raked stem), eight bays (one 16 KiB page each, numbered 01, 03 … 15 with the block size beside the number) in two tiers, deck over hold, and workers to the right taking from the stern; the evicted lane runs under the keel, the operating system line under everything, and a dotted return line labelled MSG_DONE loops over the plan from the workers back to the producers. Producer and worker boxes carry a small status square lit in the level of the task they last sent or took. Below 600 × 440 px it becomes one row of bays with producers on a bus above and workers on a bus below.

Every route is drawn like a pipe on a plan: straight runs with rounded corners. A task travels one continuous route from its producer, through the gate, along the deck between the tiers, and into its slot; it leaves the same way to the stern. Tasks travel as one-unit tags with a short tapering streak behind them that shrinks as they slow; on landing the block unfolds to its full footprint and a hairline registration frame closes in and fades. A page that takes or gives back a block size cross-fades its grid and its size marking.

Chapter zero is the hero: the h1, lede, install command and actions beside a small live hold that plots itself in once on first view (hull, then pages printing bottom up, then cargo) and then runs with traffic that swells and eases. Chapters one to seven then play one precomputed run, with engineering callouts (an anchor mark, a leader, a shoulder, text that types in) naming what each chapter's text names: the budget mapped once (an arrow up from the operating system line), a task's QXP frame typed in byte by byte as a detail callout while the camera closes on the bow, the block stowed in bay 01 with the camera on that bay, the other bays quieted, and a dimension line splitting the block into its 64 B record and payload, then the camera pulling back as the budget fills, value deciding under a flood (level 15 called out, evictions marked red), workers taking the highest level first, and the memory going back.

### Stowage plan (sandbox)
"Now flood it yourself." after the tour: a canvas plan of sixteen bays with a hold-to-load button. Slots fill in value-ramp colours over 7 % navy empties; aft, the deckhouse holds the done log, filled from the deck up with finished work, highest levels first. Below the hull runs the dashed evicted lane. A control strip holds the button, a one-line rule and three mono counters: evicted, refused (red when non-zero), asked the OS (orange "0 B").

### Motion
One family: expo-out (`cubic-bezier(0.16, 1, 0.3, 1)`) for arrivals, a symmetric curve (`cubic-bezier(0.45, 0, 0.25, 1)`) for travel; the canvas uses the same two curves as the CSS. Slots ignite and settle: a landing block unfolds from its tag and its registration frame closes in; a slot that evicts is outlined red for a beat; evicted tags, outlined red, drop into the lane under the hull and leave aft. Route dashes move the way the traffic goes. In the tour the scroll picks the chapter and time plays it: a chapter plays at its own pace when the reader reaches it and keeps moving while they read, so the stage never stops. The submit runs again after a beat; once task one is stowed, three more 256 B tasks join its page and workers take them, highest level first; the run chapters loop their stretch of one fixed run. A new chapter or a loop starting over crossfades from the last frame (0.4 s). The tour never takes the scroll over, and only the progress track follows the scroll, through a critically damped spring. The camera glides (1.1 s) only between chapters two and four, and only to show a detail. Headlines rise out of their line masks, figures print in character by character, bars grow from zero. Nothing bounces or overshoots. Loops pause off screen. Under reduced motion every sequence shows its finished state: each tour chapter shows its finished picture, callouts complete, with nothing travelling, and the sandbox draws a static idle moment.

## Do's and Don'ts

### Do:
- **Do** set every surface on plan paper or a white sheet, framed and ruled with 1px navy hairlines.
- **Do** give every sheet a header strip: a semibold title and mono meta naming its measurement conditions.
- **Do** use the value ramp only to mean value level, with level 15 in Quicx orange.
- **Do** put terminals, code, instruments and the closing band in the `.ink` scope, and nothing else.
- **Do** keep corners at 3px (4px at most) and let cells share borders.
- **Do** pair every drawing with its measured figure, drawn as ruled figure cells or inline bars.
- **Do** start every animation from the finished picture in the markup, and show that picture under reduced motion.

### Don't:
- **Don't** use glass, backdrop blur, gradients or glows.
- **Don't** spend orange on headings, links, decoration or more than one primary action per view.
- **Don't** split a heading into two colours.
- **Don't** place a kicker or eyebrow label above a heading.
- **Don't** put more than one idea and one figure in a tour chapter; tables, method notes and comparisons go in the docs behind one link.
- **Don't** use the hero-metric template (big number, small label, repeated in a row of cards); figures belong in ruled cells, tables or inline bars.
- **Don't** set text in uppercase or tracked caps, or use mono for anything but codes, bay numbers and measurements.
- **Don't** add new shadows; the sheet lift is the only one on the page.
