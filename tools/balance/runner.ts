import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import type { Sample, Scenario } from "./scenario.ts";
import { scenarioDirectory } from "./scenario.ts";

type Job = { id: string; seed: number };
type Result = Job & { sample: Sample };
export type Batch = { directory: string; jobs: Job[] };

export async function runScenarios(
	ids: readonly string[],
	seeds: readonly number[],
	directory = scenarioDirectory,
) {
	const count = Math.min(4, availableParallelism(), ids.length * seeds.length);
	const batches = Array.from(
		{ length: count },
		(): Batch => ({
			directory: directory.href,
			jobs: [],
		}),
	);
	let index = 0;
	for (const seed of seeds) {
		for (const id of ids) {
			batches[index % count]?.jobs.push({ id, seed });
			index++;
		}
	}
	const workers = batches.map(
		(workerData) =>
			new Worker(new URL("./worker.ts", import.meta.url), { workerData }),
	);
	try {
		const results = await Promise.all(
			workers.map(
				(worker) =>
					new Promise<Result[]>((resolve, reject) => {
						worker.once("message", resolve);
						worker.once("error", reject);
						worker.once("exit", (code) => {
							reject(
								new Error(
									`Balance worker exited before reporting (code ${code}).`,
								),
							);
						});
					}),
			),
		);
		const byScenario = new Map(ids.map((id) => [id, [] as Sample[]]));
		for (const { id, sample } of results.flat())
			byScenario.get(id)?.push(sample);
		for (const samples of byScenario.values())
			samples.sort((a, b) => a.seed - b.seed);
		return { workers: count, byScenario };
	} finally {
		await Promise.all(workers.map((worker) => worker.terminate()));
	}
}

export function summarize(scenario: Scenario, samples: readonly Sample[]) {
	const { label, target, comparison, source, measure } = scenario.metric;
	const { value, breakdown } = measure(samples);
	const passed =
		value !== null &&
		(comparison === ">="
			? value >= target
			: comparison === ">"
				? value > target
				: value <= target);
	return {
		id: scenario.id,
		description: scenario.description,
		metric: label,
		value,
		breakdown,
		target: { comparison, value: target, source },
		status: passed ? "pass" : "miss",
		worst: samples
			.toSorted((a, b) => a.score - b.score || a.seed - b.seed)
			.slice(0, 3),
	};
}
