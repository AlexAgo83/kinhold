import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { findRoute } from "./pathfinding.ts";
import { createSeededRandom } from "./seeded-random.ts";
import {
	createSimulation,
	FACTION_PERIOD_TICKS,
	STUCK_SECONDS,
	TICK_MICROSECONDS,
	TICK_SECONDS,
} from "./simulation.ts";
import {
	createWorldMap,
	distance,
	MAP_SIDE,
	REGION_SIDE,
} from "./world-map.ts";

test("routes between opposite corners and pays terrain costs within a region", () => {
	const map = createWorldMap(createSeededRandom(17));
	const start = { x: 0, y: 0 };
	const goal = { x: MAP_SIDE - 1, y: MAP_SIDE - 1 };
	const route = findRoute(map, start, goal);
	expect(route.at(-1)).toEqual(goal);
	expect(
		route.every(
			(step, index) => distance(step, route[index - 1] ?? start) === 1,
		),
	).toBe(true);

	const terrain = map.regions[0]?.terrain;
	if (!terrain) throw new Error("Missing first region.");
	terrain.fill(1);
	terrain[1] = 4;
	expect(findRoute(map, start, { x: 2, y: 0 })).toEqual([
		{ x: 0, y: 1 },
		{ x: 1, y: 1 },
		{ x: 2, y: 1 },
		{ x: 2, y: 0 },
	]);
});

test("keeps a thousand agents moving through changing player bubbles", () => {
	const sim = createSimulation(1_000, [{ x: 7, y: 7 }], createSeededRandom(31));
	sim.advance(40 * TICK_MICROSECONDS);
	const destinations = sim.state.agents.map((agent) => agent.goal);
	sim.setPlayers([
		{ x: 12, y: 48 },
		{ x: 48, y: 12 },
		{ x: 48, y: 48 },
		{ x: 32, y: 32 },
	]);
	expect(sim.state.agents.map((agent) => agent.goal)).toEqual(destinations);
	sim.advance(160 * TICK_MICROSECONDS);
	expect(sim.state.completedJourneys).toBeGreaterThan(1_000);
	expect(sim.state.promotions).toBeGreaterThan(0);
	expect(sim.state.demotions).toBeGreaterThan(0);
	const snapshotIds = new Set(
		sim.state.players.flatMap((_, index) =>
			sim.bubbleSnapshot(index).agents.map(({ id }) => id),
		),
	);
	expect(snapshotIds.size).toBeGreaterThan(0);
	expect(snapshotIds.size).toBeLessThan(1_000);
	for (const agent of sim.state.agents) {
		expect(agent.detailed).toBe(snapshotIds.has(agent.id));
		expect(agent.maxStationaryTicks * TICK_SECONDS).toBeLessThanOrEqual(
			STUCK_SECONDS,
		);
	}
});

test("keeps five factions fed and reproduces the same state hash", () => {
	function replay(seed: number) {
		const sim = createSimulation(
			75,
			[{ x: REGION_SIDE, y: REGION_SIDE }],
			createSeededRandom(seed),
		);
		sim.advance(FACTION_PERIOD_TICKS * TICK_MICROSECONDS);
		const { factions } = sim.state;
		expect(factions).toHaveLength(5);
		expect(
			factions.every(
				(faction) =>
					faction.lastDecision !== null &&
					faction.food > 0 &&
					faction.foodShortfall === 0,
			),
		).toBe(true);
		expect(factions.some((faction) => faction.regions.length > 1)).toBe(true);
		const territories = factions.flatMap(({ regions }) => regions);
		expect(new Set(territories).size).toBe(territories.length);
		return createHash("sha256").update(JSON.stringify(sim.state)).digest("hex");
	}
	const hash = replay(42);
	expect(replay(42)).toBe(hash);
	expect(replay(43)).not.toBe(hash);
});

test("keeps the coarse movement interval across a demotion", () => {
	const start = { x: 10, y: 10 };
	const sim = createSimulation(1, [start], createSeededRandom(23));
	const agent = sim.state.agents[0];
	if (!agent) throw new Error("Missing test agent.");
	agent.position = start;
	agent.goal = { x: 31, y: 10 };
	sim.setPlayers([start]);
	for (const region of sim.state.map.regions) region.terrain.fill(4);

	sim.advance(20 * TICK_MICROSECONDS);
	expect(agent.detailed).toBe(true);
	expect(agent.stationaryTicks).toBe(3);
	sim.setPlayers([{ x: MAP_SIDE - 1, y: MAP_SIDE - 1 }]);
	expect(agent.detailed).toBe(false);
	const previous = agent.position;
	sim.advance(5 * TICK_MICROSECONDS);
	expect(agent.position).not.toEqual(previous);
	expect(agent.maxStationaryTicks * TICK_SECONDS).toBeLessThanOrEqual(
		STUCK_SECONDS,
	);
});
