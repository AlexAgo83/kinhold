# Simulation

- Keep runtime imports within `src/sim/`. Headless tests may use Vitest and Node built-ins.
- Accept elapsed time and a seeded random stream from the caller. Keep the simulation independent of clocks, global randomness, networking, the DOM, Babylon and translated text.
- Advance by whole ticks. Keep tests deterministic and prefer semantic assertions.
- Run `npm test -- src/sim`. Name scenario suites `*.scenario.test.ts`; the budget is 2 s per scenario and 100 ms per unit test.
