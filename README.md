# Kinfall

Code name of an open-world squad sandbox RPG in 3D for 1 to 4 players. The product brief is `logics/product/prod_001_kinfall.md`.

## Run locally

Use Node 22.12 or later in the Node 22 series and npm.

```sh
nvm use
npm ci
npm run dev
```

Open the URL Vite prints to see the empty scene and the current version. The shell selects English or French from browser preferences, with English as the fallback.

## Validate changes

Install Chromium for Playwright and put Logics Manager and Gitleaks on your path. On Linux x64, the installer below supplies the pinned Gitleaks binary in `.cache/bin/`, where validation looks first. On Linux, add `--with-deps` to the Playwright install command if browser system libraries are missing.

```sh
npm exec -- playwright install chromium
pipx install logics-manager==2.24.7
bash tools/install-gitleaks.sh
npm run ci
```

`npm run ci` checks versions, formatting and lint, strict types, simulation coverage, repository rules, dependencies, Logics docs, and secrets. It builds the app, runs the Chromium smoke test and refreshes [the code map](docs/map.md). Keep the refreshed map with your changes and run validation before pushing.

Use `npm test -- path/to/file.test.ts` to run a single suite. Run `npm run build` for the production bundle, and `npm run test:browser` after rebuilding to rerun the browser smoke test.

## Contribute

Read [AGENTS.md](AGENTS.md) for layer boundaries and the [technical foundations ADR](logics/architecture/adr_001_technical_foundations.md) for the architecture. Add player-facing text to both catalogs. Keep private identifiers out of repository files and commit messages. You may add private search terms to the gitignored `.privacy-terms` file, one per line. Record asset sources and licenses in [THIRD_PARTY.md](THIRD_PARTY.md).

The source code is available under the [MIT license](LICENSE).
