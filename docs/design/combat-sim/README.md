# Studio Combat tab

A tab beside Models in the Studio (`/?viewer=1`, or `&tab=combat`) that fights a company against hostiles with the real
combat code (`stepPack`, `memberGoals`), so fights can be judged by eye and by number. Approved mockup:
`mockup-light.png` and `mockup-dark.png`; the built tab: `built-light.png` and `built-dark.png`.

## Elements

- Camps: Company (members) and Hostiles, each 1 to 20 fighters with weapon, melee level and stance; hostiles are
  bandits, wolves or a mix. Presets: Melee, Wolves, Mixed.
- Settings: seed, terrain (flat for now), start distance between the two lines.
- Canvas: top view; overlays Targets (who is set on whom), Places (reach rings), Threat (ring width by damage taken),
  Health.
- Reading: duration, standing counts, target switches, longest time circling without striking, minimum body
  distance, distinct duels, damage dealt by each camp.
- Transport: Launch, Pause or Resume, Step (one tenth of a second), Same seed (replay), speed x1 to x3, and a batch of
  50 fights (one seed after another) with the company's win rate and the mean duration.

## Where it lives

`src/app/combat-sim.ts` is the engine: deterministic for a seed, no rendering. `src/app/combat-sim-view.ts` and
`combat-sim-canvas.ts` are the tab, handed to the Studio by `bootstrap`. `tools/combat-sim.browser.spec.ts` plays it with real clicks.

## Limits of this first version

The canvas is a flat top view, not the animated 3D figures; the terrain is flat. The company side is always members;
hostile against hostile is not offered yet. The wolf's weapon row has no effect.
