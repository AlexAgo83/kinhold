@LOGICS.md

# Kinfall repository

Use Node 22. Install dependencies with `npm ci`. Start the app with `npm run dev`.

- Run `npm run ci` for the same validation used by GitHub Actions. Install Chromium, Logics Manager and Gitleaks as described in the README.
- Run `npm run typecheck` for both TypeScript projects, `npm test -- path/to/file.test.ts` for one suite, and `npm run build` for the production bundle.
- Use the [generated code map](docs/map.md) to find modules. Avoid reading binaries, dependencies, build output or generated reports. Keep files under 500 lines or record a reason in `docs/file-length-exceptions.md`.

## Layers

- `src/main.ts` imports and calls `bootstrap`. `src/app/` composes UI, render, net, sim and content.
- `src/sim/` is deterministic and self-contained. `src/net/`, `src/render/` and `content/` may import simulation types. Only render can import Babylon.
- `src/audio/` is plain Web Audio and imports no other layer; `src/app/` feeds it the camera as the listener.
- `src/ui/` owns localized display text. Use catalog messages in UI and render. English defines catalog keys and French ships alongside it.
- `server/` may import simulation, protocol and content. `tools/` contains repository tooling.
- Keep unit tests below 100 ms and `*.scenario.test.ts` tests below 2 s. Keep local validation below 60 s.

## Publication

- Keep private identifiers, paths, network addresses and credentials out of files and commit messages. Put optional private search terms in the gitignored `.privacy-terms` file.
- Run `npm run ci` before pushing. Use English for project text and update `THIRD_PARTY.md` before adding an asset.
