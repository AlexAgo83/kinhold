import { parentPort, workerData } from "node:worker_threads";
import type { Batch } from "./runner.ts";
import { discoverScenarios } from "./scenario.ts";

const { directory, jobs }: Batch = workerData;
const scenarios = await discoverScenarios(new URL(directory));

parentPort?.postMessage(
	jobs.map(({ id, seed }) => {
		const scenario = scenarios.get(id);
		if (!scenario) throw new Error(`Unknown balance scenario: ${id}`);
		return { id, seed, sample: { seed, ...scenario.run(seed) } };
	}),
);
