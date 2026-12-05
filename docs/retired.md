# Retired work

Kinhold keeps one world while its foundation is built: Thistlewake, the character creator and the model studio. Everything else was removed in December 2026 to make the project lighter and its validation shorter. The topics below are expected to come back, so each entry names what was removed and where to find it.

Every file listed here is intact at commit `e060009` ("Stream an edgeless world around Thistlewake"). To bring a file or folder back, check it out from that commit:

```sh
git checkout e060009 -- src/sim/combat.ts
git show e060009:src/sim/combat.ts
```

The design documents under `docs/design/` stay in the repository: squads, combat, memory, factions and the event director are still the product's direction.

## The Ford and the ferry

The first playable slice: the Ford valley, the ferry crossing that led to it, the base and its HUD, discovery and the map overlay.

- Code: `src/app/ford-session.ts`, `src/app/ford-discovery.ts`, `src/app/ford-map-view.ts`, `src/app/ford-bench.ts`, `src/app/ferry-session.ts`, `src/app/ferry-input.ts`, `src/app/ferry-view.ts`, `src/render/ford-scene.ts`, `src/render/ford-landscape.ts`, `src/render/ford-dressing.ts`, `src/render/ford-map-overlay.ts`, `src/render/ferry-camera.ts`, `src/render/ferry-dressing.ts`, `src/render/ferry-landscape.ts`, `src/ui/ford-hud.ts`, `src/ui/ford-base-hud.ts`, `src/ui/ford-company.ts`, `src/ui/ford-settings.ts`, `src/ui/ferry-panel.ts`, `src/ui/ford.css`, `src/ui/ford-map.css`.
- Simulation: `src/sim/ford-simulation.ts`, `src/sim/ford-world.ts`, `src/sim/ford-director.ts`, `src/sim/ford-failure.ts`, `src/sim/ford-tactics.ts`, `src/sim/ferry-goals.ts`, `src/sim/ferry-survivors.ts`, `src/sim/world-map.ts`, `src/sim/pathfinding.ts`, `src/sim/field-path.ts`, `src/sim/fixed-timestep.ts`, `src/sim/simulation.ts`, `src/sim/seeded-random.ts`, `src/sim/factions.ts`.
- Content: `content/ford.ts`, `content/ford-field.ts`, `content/ford-combat.ts`.
- Saves: version 1 saves (the Ford's order journal) are no longer read; Thistlewake saves are version 2.
- Tests: `tools/ford.browser.spec.ts`, `src/app/ford.scenario.test.ts`, `src/app/ferry-survivors.scenario.test.ts`, `src/app/failure.scenario.test.ts`, `src/app/ford-save.test.ts`, `src/render/ferry-camera.test.ts`, `src/sim/ford-tactics.test.ts`, `src/sim/determinism.scenario.test.ts`, `src/sim/target-scale.scenario.test.ts` (the 1,000-agent simulation prototype, see `docs/performance/simulation.md`).

## Combat and the squad

Turn-based field combat with forecasts and narrated hits, rescues and captures, and a squad whose members remember who helped them.

- Code: `src/app/combat-session.ts`, `src/app/combat-narration.ts`, `src/app/ford-combat-camera.ts`, `src/app/squad-view.ts`, `src/app/squad-narration.ts`, `src/render/combat-field.ts`, `src/ui/combat-panel.ts`, `src/ui/squad-panel.ts`, `src/ui/squad-hints.ts`, `src/ui/squad-portraits.ts`, `src/ui/memory-tooltip.ts`, `src/ui/portrait.ts`, `src/ui/combat.css`, `src/ui/squad.css`.
- Simulation: `src/sim/combat.ts`, `src/sim/combat-squad.ts`, `src/sim/combat-forecast.ts`, `src/sim/combat-rules.ts`, `src/sim/combat-fighter.ts`, `src/sim/combat-movement.ts`, `src/sim/combat-aid.ts`, `src/sim/squad-memory.ts`. `src/sim/combat-types.ts` stays: Thistlewake uses its point type.
- Balance tooling: `tools/balance/` (scenario runner, combat, director and weapon scenarios).
- Tests: `tools/combat.browser.spec.ts`, `src/app/combat.scenario.test.ts`, `src/app/squad.scenario.test.ts`, `src/sim/combat.test.ts`, `src/sim/squad-memory.test.ts`.

## Playtest

The invite-only playtest build: consent, text and voice retellings reopened after 48 hours, telemetry, and its server.

- Code: `src/app/playtest.ts`, `src/app/playtest-session.ts`, `src/net/playtest-protocol.ts`, `src/ui/playtest-consent.ts`, `src/ui/playtest-retelling.ts`, `src/ui/playtest-voice.ts`, `src/ui/playtest-voice-worklet.js`, `src/ui/playtest.css`, `server/` (store, validation and HTTP server), `tools/export-retellings.ts`.
- Scripts: `npm run playtest:serve`, `npm run playtest:export`.
- Docs: `docs/playtest.md` describes the protocol and the Render setup.
- Tests: `tools/playtest.browser.spec.ts`, `server/playtest-store.test.ts`.

## Fluent narration

The Ford, ferry, squad and combat narration was written in Fluent for French plural, gender and article agreement. Nothing reads it any more, so the bundle and its dependency went with those topics. Bring it back with the narration it serves.

- Code: `src/ui/catalogs/events.ts`, `src/ui/catalogs/event-keys.ts`, `src/ui/catalogs/en.ftl`, `src/ui/catalogs/fr.ftl`, the event branch of `src/ui/catalogs/format-message.ts` and the `@fluent/bundle` dependency.
- Tests: the Fluent cases of `src/ui/catalogs/format-message.test.ts` and `tools/localization.test.ts`.

## Interface gallery and benches

- The `/ui-gallery` page and its components: `src/ui/gallery.ts`, `src/ui/gallery-portraits.ts`, `src/ui/gallery.css`, `src/ui/button.ts`, `src/ui/panel.ts`, `src/ui/gauge.ts`, `src/ui/glyph.ts`; test `tools/ui-gallery.browser.spec.ts`. The design tokens and themes stay.
- The rendering prototype bench (`?bench=1`): `src/render/bench-scene.ts`, `src/render/bench-crowd.ts`, `src/render/bench-light.ts`, `src/render/bench-terrain.ts` (results in `docs/performance/rendering.md`). Thistlewake's own benchmark, `tools/bench-region.mjs`, stays.

## Assets

The models below were shown only by the Ford or the model studio. Their sources, authors and checksums are in `THIRD_PARTY.md` and `src/render/model-manifest.ts` at `e060009`.

- CC0 models in `assets/ford/`: `adventurer`, `bench-humanoid`, `cart`, `fence`, `ferry`, `fire`, `gate`, `grass`, `hut`, `pine`, `reeds`, `rock`, `ruin`, `slab`, `tent`, `tree`, `wheat`, `wolf`, `wreckage` and the other Quaternius and KayKit props.
- Generated models: `gen-boat`, `gen-cart`, `gen-hut-a`, `gen-hut-b`.
- Unused flora in `assets/ford/flora/`: `namaqualand_stones_01`, `periwinkle_plant`, `root_cluster_01`, `rusted_wheel_rim_01`, `shrub_01`, `stone_fire_pit`, `wicker_basket_01`, `wine_barrel_01`, `wooden_axe`, `wooden_bucket_01`, `wooden_crate_01`, `wooden_crate_02`, `wooden_lantern_01`.
