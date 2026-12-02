import { createSeededRandom } from "../../../src/sim/seeded-random.ts";
import type { Scenario } from "../scenario.ts";

const scenarios: Scenario[] = [
	{
		id: "fixture",
		description: "A fixture with a seeded draw and a minimum target.",
		metric: {
			label: "Lowest roll",
			target: 0,
			comparison: ">=",
			source: "Fixture",
			measure: (samples) => ({
				value: Math.min(...samples.map(({ score }) => score)),
			}),
		},
		run(seed) {
			const roll = createSeededRandom(seed)();
			return { score: roll, outcome: { roll } };
		},
	},
];
export default scenarios;
