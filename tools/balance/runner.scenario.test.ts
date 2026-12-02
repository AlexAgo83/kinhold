import { expect, test } from "vitest";
import { runScenarios, summarize } from "./runner.ts";
import { discoverScenarios } from "./scenario.ts";

test("discovers an added scenario fixture and reproduces its worst result in a new worker", async () => {
	const directory = new URL("./fixtures/", import.meta.url);
	const scenarios = await discoverScenarios(directory);
	const fixture = scenarios.get("fixture");
	if (!fixture) throw new Error("Missing scenario fixture.");
	const { byScenario } = await runScenarios(["fixture"], [2, 0, 1], directory);
	const samples = byScenario.get("fixture") ?? [];
	expect(samples.map(({ seed }) => seed)).toEqual([0, 1, 2]);
	const result = summarize(fixture, samples);
	expect(result.status).toBe("pass");
	const worst = result.worst[0];
	if (!worst) throw new Error("Missing worst-case seed.");
	expect(result.value).toBe(worst.score);
	const replay = await runScenarios(["fixture"], [worst.seed], directory);
	expect(replay.byScenario.get("fixture")).toEqual([worst]);
});
