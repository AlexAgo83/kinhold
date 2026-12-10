# Kinfall

The interface of Kinfall reads like a field notebook carried across the Broad: parchment, ink, and one cold colour that belongs to the Closes. It sits over a bright 3D world, so it must stay quiet, legible at a glance and identical in English and French.

## Principles

- **Parchment and ink, with matter.** Panels are sheets of field paper: grain over `surface-100`, an outer `ink-muted` edge, an inner `rule` line and ink corner ticks. They lift off the scene with `shadow-panel`, a hard edge, plus a soft drop. Light is only ever a faint top sheen; no glass, no glow.
- **Spill is the only cold colour.** `spill` marks what leaks from a Close (artifacts, Sighs, Tender signals) and nothing else. It never carries meaning alone: it always comes with the spill glyph (a small open diamond).
- **Never colour alone.** Mind states pair a colour, a glyph and a word: calm (round, `state-calm`), shaken (triangle, `state-shaken`), breaking (diamond, `state-breaking`). The three differ in lightness, not hue only.
- **One health scale.** Every health bar fills to its value and steps through three colours on the same thresholds (`health-level.ts`: healthy from 80, hurt from 40, critical below): `health-healthy`, `health-hurt`, `health-critical` for the company, the `health-hostile-*` hue on the same steps for hostiles. The fill length is the primary cue. The bar above a figure is the whole body's state ("Whole body: 62%" to assistive technology, no tooltip since the floats never take the pointer). The bar on a company card is the worst wound, named in its tooltip and label ("Worst wound: Left arm, 34%"). The selection card has no bar of its own: its wound tag already names the worst part.
- **Show levels, never formulas.** Opinion, courage or hunger appear as gauges and words; numbers only where players count (tallies, days, Shut-years).
- **The world palette stays in the world.** `sky`, `meadow`, `ochre` and `terracotta` are for illustrations, maps and large fields. `ochre` doubles as the `action` fill for the one primary button per panel.

## Motion

The interface is alive, never soft. Motion is ink and paper: things settle with intent and nothing bounces or floats.

- Easing: `--ease-ink` (fast start, firm stop) for most changes, `--ease-paper` (a slight overshoot) for things that unfold or slide into place.
- Durations: `--dur-quick` 120 ms for presses, `--dur-base` 240 ms for hovers and state changes, `--dur-slow` 420 ms for panels, tooltips, gauges and rings.
- Entrances: panels unfold from their anchored edge, then their rows rise 60 ms apart; tooltips spread in like ink from their anchor corner.
- Feedback: hover sweeps ink across a button, a press sinks it 2px onto its base, the active order is an ink plate that slides between orders.
- Values never jump: gauges ease to their new width while their number counts to it; the composure ring eases to its new length.
- Living states: shaken glyphs tremble slightly, breaking glyphs emit a slow pulse ring, low gauges throb, spill shimmers. Motion never replaces the word or the glyph.
- `prefers-reduced-motion` and the in-game setting turn every animation off; the interface stays complete without it.

## Content

- English is the source language; every string is a localization key. Layouts allow 30% longer text (French) and accented Latin characters.
- Sentence case everywhere, including buttons and labels. No capitals tracking, no exclamation marks.
- Memories are written as the character would say them, short and concrete: "Saved me from the Ash Dogs, day 12." "Left me at the ford."
- World terms keep their invented spelling in every language: Closes, Tenders, spill, Sighs, Lowkin, the Latch, Prisers, Gleaners, the Furrow.

## Type

- `display` (Cormorant Garamond, SIL Open Font License): titles, panel headings, names of people and places.
- `text` (Karla, SIL Open Font License): everything else. `label` at 13px is the smallest text in the game.
- Numbers use `figure` with tabular figures so counters do not jump.

## Layout and scale

- Spacing steps `space-1` to `space-6`; panel padding is `space-4`, gaps between panels `space-6`.
- The whole interface scales from 75% to 150% with one setting; nothing is sized in viewport units.
- Panels are anchored to screen edges and never cover the squad's centre of view.

## Accessibility

- Text meets 4.5:1 on `surface-100` and `surface-200` in both themes; icons, borders and the focus ring meet 3:1.
- `ink-muted` is not used on `surface-300`.
- Every control has a 2px `focus` ring with a 2px offset and a keyboard shortcut shown in its tooltip.

## Themes

- **Parchment**: the default, for day scenes and menus.
- **Dusk**: for night, Lanternfell and players who prefer a dark interface. Same tokens, same rules.

## Components

Button, Panel, Portrait, Gauge, OrderBar and MemoryTooltip are the first set. Their styles live in `components.css` and use only these tokens; each has a README with its rules.

The [character creator](../interface/README.md#4-character-creator) uses a dark family rail, parchment panels for family controls and identity, and a compact parchment toolbar over the 3D preview. On narrow screens the rail runs across the top and the preview, family controls and identity stack below it.

The [character sheet](../interface/README.md#3-character-sheet-and-inventory) uses a parchment dialog with a sticky header and three columns. The condition, characteristics and backpack stack on narrow screens. Equipment slots pair labels with the paper doll and its dashed lines. Backpack cells mark a valid or invalid footprint with the state colours and a spoken status. Both motion preferences apply to the sheet entrance and its low-health pulse.

The [Studio](../interface/README.md#5-studio) shares the creator's rail and preview frame. Parchment sheets hold a searchable model list and an inspector. A transport below the orbit pane makes playback and elapsed clip time visible together. On narrow screens the rail spans the top, then the preview, model list and inspector stack. The budget pairs the round or triangular state glyph with text.
