import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { findRoute } from "../src/sim/pathfinding.ts";
import { createSeededRandom } from "../src/sim/seeded-random.ts";
import {
	createSimulation,
	STUCK_SECONDS,
	TICK_MICROSECONDS,
	TICK_SECONDS,
} from "../src/sim/simulation.ts";
import { MAP_SIDE } from "../src/sim/world-map.ts";

const agentCount = 1_000;
const tickCount = 10_000;
const seed = 42;
const playerMovePeriod = 100;
const label = process.argv[2] ?? "baseline";
const commit = execFileSync("git", ["rev-parse", "HEAD"], {
	encoding: "utf8",
}).trim();
const workingTree = execFileSync("git", ["status", "--porcelain"], {
	encoding: "utf8",
}).trim()
	? "dirty"
	: "clean";
const random = createSeededRandom(seed);
const playersFor = (phase) => {
	const anchors = [
		[12, 12],
		[48, 12],
		[12, 48],
		[48, 48],
	];
	return anchors.slice(0, 1 + (phase % anchors.length)).map(([x, y], i) => ({
		x: (x + phase * 7) % MAP_SIDE,
		y: (y + phase * 11 + i * 5) % MAP_SIDE,
	}));
};

let longestRouteMs = 0;
let detailedRoutes = 0;
const sim = createSimulation(
	agentCount,
	playersFor(0),
	random,
	(map, start, goal) => {
		const began = performance.now();
		const route = findRoute(map, start, goal);
		longestRouteMs = Math.max(longestRouteMs, performance.now() - began);
		detailedRoutes++;
		return route;
	},
);

const tickTimes = [];
const snapshotSizes = [];
let maxDetailedAgents = 0;
for (let index = 0; index < tickCount; index++) {
	const phase = Math.floor(index / playerMovePeriod);
	const began = performance.now();
	if (index > 0 && index % playerMovePeriod === 0)
		sim.setPlayers(playersFor(phase));
	sim.advance(TICK_MICROSECONDS);
	tickTimes.push(performance.now() - began);

	const playerIndex = index % sim.state.players.length;
	snapshotSizes.push(
		Buffer.byteLength(JSON.stringify(sim.bubbleSnapshot(playerIndex))),
	);
	let detailedAgents = 0;
	for (const agent of sim.state.agents) {
		if (agent.detailed) detailedAgents++;
	}
	maxDetailedAgents = Math.max(maxDetailedAgents, detailedAgents);
}

function summarize(samples) {
	const sorted = samples.toSorted((a, b) => a - b);
	const middle = sorted.length / 2;
	const median =
		(sorted[Math.ceil(middle) - 1] + sorted[Math.floor(middle)]) / 2;
	return {
		median,
		p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
		max: sorted.at(-1),
	};
}

const stationarySeconds = sim.state.agents.map(
	(agent) => agent.maxStationaryTicks * TICK_SECONDS,
);
const result = {
	commit,
	workingTree,
	label,
	node: process.version,
	seed,
	agentCount,
	tickCount,
	tickSeconds: TICK_SECONDS,
	playerMovePeriod,
	tickMs: summarize(tickTimes),
	stuckAgents: stationarySeconds.filter((seconds) => seconds > STUCK_SECONDS)
		.length,
	stuckThresholdSeconds: STUCK_SECONDS,
	maxStationarySeconds: Math.max(...stationarySeconds),
	longestRouteMs,
	detailedRoutes,
	snapshotBytes: summarize(snapshotSizes),
	maxDetailedAgents,
	promotions: sim.state.promotions,
	demotions: sim.state.demotions,
	completedJourneys: sim.state.completedJourneys,
	foodShortfall: sim.state.factions.reduce(
		(total, faction) => total + faction.foodShortfall,
		0,
	),
};

mkdirSync(new URL("../perf/", import.meta.url), { recursive: true });
appendFileSync(
	new URL("../perf/sim.jsonl", import.meta.url),
	`${JSON.stringify(result)}\n`,
);
console.log(JSON.stringify(result, null, 2));
if (result.stuckAgents > 0) process.exitCode = 1;
