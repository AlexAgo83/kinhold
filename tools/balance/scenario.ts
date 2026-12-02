import { readdir } from "node:fs/promises";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export type Sample = {
	seed: number;
	score: number;
	outcome: Record<string, Json>;
};

export type Scenario = {
	id: string;
	description: string;
	metric: {
		label: string;
		target: number;
		comparison: ">=" | ">" | "<=";
		source: string;
		measure(samples: readonly Sample[]): {
			value: number | null;
			breakdown?: Record<string, number>;
		};
	};
	run(seed: number): Omit<Sample, "seed">;
};

export const scenarioDirectory = new URL("./scenarios/", import.meta.url);

export async function discoverScenarios(directory = scenarioDirectory) {
	const scenarios = new Map<string, Scenario>();
	const entries = await readdir(directory, { withFileTypes: true });
	for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
		if (!entry.isFile() || !entry.name.endsWith(".scenario.ts")) continue;
		const { default: definitions }: { default: Scenario[] } = await import(
			new URL(entry.name, directory).href
		);
		for (const scenario of definitions) {
			if (!/^[a-z][a-z0-9-]*$/.test(scenario.id) || scenario.id === "all")
				throw new Error(`Invalid scenario identifier: ${scenario.id}`);
			if (scenarios.has(scenario.id))
				throw new Error(`Duplicate scenario identifier: ${scenario.id}`);
			scenarios.set(scenario.id, scenario);
		}
	}
	return scenarios;
}

export function pairedPercentages(
	samples: readonly Sample[],
	first: string,
	second: string,
) {
	const percentage = (key: string) =>
		(samples.reduce((sum, { outcome }) => sum + Number(outcome[key]), 0) *
			100) /
		samples.length;
	const a = percentage(first);
	const b = percentage(second);
	return { value: a - b, breakdown: { [first]: a, [second]: b } };
}
