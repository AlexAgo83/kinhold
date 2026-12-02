import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { runScenarios, summarize } from "./runner.ts";
import { discoverScenarios } from "./scenario.ts";

function integer(value: string, minimum: number, option: string) {
	const number = /^[0-9]+$/.test(value) ? Number(value) : NaN;
	if (!Number.isInteger(number) || number < minimum || number > 0xffffffff)
		throw new Error(
			`${option} must be an integer from ${minimum} to 4294967295.`,
		);
	return number;
}

async function main() {
	const { values, positionals } = parseArgs({
		options: {
			seeds: { type: "string" },
			seed: { type: "string" },
			help: { type: "boolean" },
		},
		allowPositionals: true,
	});
	const scenarios = await discoverScenarios();
	const ids = [...scenarios.keys()];
	if (values.help) {
		console.log(
			"Usage: npm run balance -- [scenario|all] [--seeds N | --seed N]",
		);
		console.log(`Scenarios: ${ids.join(", ")}`);
		return;
	}
	const [id = "all"] = positionals;
	if (positionals.length > 1 || (id !== "all" && !scenarios.has(id)))
		throw new Error(`Choose all or one scenario: ${ids.join(", ")}`);
	if (values.seed !== undefined) {
		if (id === "all" || values.seeds !== undefined)
			throw new Error(
				"--seed requires one scenario and cannot be combined with --seeds.",
			);
		const seed = integer(values.seed, 0, "--seed");
		const { byScenario } = await runScenarios([id], [seed]);
		console.log(JSON.stringify(byScenario.get(id)?.[0], null, 2));
		return;
	}
	const seedCount = integer(values.seeds ?? "200", 1, "--seeds");
	const selected = id === "all" ? ids : [id];
	const { workers, byScenario } = await runScenarios(
		selected,
		Array.from({ length: seedCount }, (_, seed) => seed),
	);
	const results = selected.map((key) => {
		const scenario = scenarios.get(key);
		const samples = byScenario.get(key);
		if (!scenario || !samples?.length) throw new Error(`No samples for ${key}`);
		return summarize(scenario, samples);
	});
	const report = { seedCount, firstSeed: 0, workers, scenarios: results };
	const markdown = [
		"# Kinfall balance report",
		"",
		`${seedCount} seeds per scenario, starting at 0, on ${workers} worker threads.`,
		"",
		"| Scenario | Metric | Value | Target | Result | Worst seeds |",
		"| --- | --- | ---: | --- | --- | --- |",
		...results.map(
			({ id, metric, value, target, status, worst }) =>
				`| ${id} | ${metric} | ${value?.toFixed(2) ?? "Unavailable"} | ${target.comparison} ${target.value} | ${status} | ${worst.map(({ seed }) => seed).join(", ")} |`,
		),
		...results.flatMap(({ id, description, target, breakdown, worst }) => [
			"",
			`## ${id}`,
			"",
			description,
			"",
			`Target source: ${target.source}`,
			"",
			...Object.entries(breakdown ?? {}).map(
				([key, value]) => `- ${key}: ${value.toFixed(2)}`,
			),
			"",
			`Replay: \`npm run balance -- ${id} --seed ${worst[0]?.seed}\``,
		]),
		"",
	].join("\n");
	const directory = new URL("../../perf/", import.meta.url);
	await mkdir(directory, { recursive: true });
	await Promise.all([
		writeFile(
			new URL("balance.json", directory),
			`${JSON.stringify(report, null, 2)}\n`,
		),
		writeFile(new URL("balance.md", directory), markdown),
	]);
	console.log("Wrote perf/balance.md and perf/balance.json.");
}

try {
	await main();
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
