import { expect, test } from "vitest";
import { fordContent } from "../../content/ford.ts";
import {
	createFordSimulation,
	FORD_TICK_MICROSECONDS,
} from "../sim/ford-simulation.ts";
import { createSeededRandom } from "../sim/seeded-random.ts";
import { distance, MAP_SIDE, terrainCost } from "../sim/world-map.ts";

const DAY_MICROSECONDS = 480_000_000;
const HOUR_MICROSECONDS = DAY_MICROSECONDS / 24;
const THREE_DAYS = 3 * DAY_MICROSECONDS;

test("feeds the village and pack and completes a raid without stuck agents over three Ford days", () => {
	const sim = createFordSimulation(fordContent, createSeededRandom(42));
	const initial = sim.snapshot();
	expect(
		initial.agents.filter(({ faction }) => faction === "village"),
	).toHaveLength(18);
	expect(
		initial.agents.filter(({ faction }) => faction === "dustTeeth"),
	).toHaveLength(7);
	expect(
		initial.agents.filter(({ faction }) => faction === "wolves"),
	).toHaveLength(4);
	const fedVillagers = new Set<number>();
	const fedWolves = new Set<number>();
	const workersAtToll = new Set<number>();
	const wolvesAtRuin = new Set<number>();
	const travellers = new Set<number>();
	let raids = 0;
	let returnedFood = 0;
	let crossed = 0;
	let stopped = 0;
	let invalidSteps = 0;
	let previous = initial.agents;
	const seam = fordContent.ford.x;

	for (
		let elapsed = 0;
		elapsed < THREE_DAYS;
		elapsed += FORD_TICK_MICROSECONDS
	) {
		for (const event of sim.advance(FORD_TICK_MICROSECONDS)) {
			if (event.type === "ate" && event.faction === "village")
				fedVillagers.add(event.agentId);
			if (event.type === "ate" && event.faction === "wolves")
				fedWolves.add(event.agentId);
			if (event.type === "raidDecided") {
				expect(event.hunger).toBeGreaterThanOrEqual(16);
				expect(event.visibleFood).toBeGreaterThan(0);
				raids++;
			}
			if (event.type === "lootReturned") returnedFood += event.food;
		}
		const { agents } = sim.snapshot();
		for (const [index, agent] of agents.entries()) {
			const before = previous[index];
			if (!before) throw new Error("An agent appeared during the scenario.");
			const movement = distance(before.position, agent.position);
			if (movement > 0) travellers.add(agent.id);
			if (distance(agent.position, agent.destination) > 0 && movement === 0)
				stopped++;
			if (
				movement > 1 ||
				!Number.isFinite(terrainCost(sim.world.map, agent.position))
			)
				invalidSteps++;
			const wasWest = before.position.x < seam;
			const isWest = agent.position.x < seam;
			if (wasWest !== isWest) {
				crossed++;
				expect(
					Math.abs(agent.position.y - fordContent.ford.y),
				).toBeLessThanOrEqual(fordContent.river.fordRadius);
			}
			if (
				agent.faction === "village" &&
				distance(agent.position, fordContent.tollPost.position) === 0
			) {
				workersAtToll.add(agent.id);
			}
			if (
				agent.faction === "wolves" &&
				distance(agent.position, fordContent.ruin) === 0
			)
				wolvesAtRuin.add(agent.id);
		}
		previous = agents;
	}

	expect(sim.snapshot()).toMatchObject({ day: 4, hour: 0 });
	expect(fedVillagers.size).toBe(18);
	expect(fedWolves.size).toBe(4);
	expect(workersAtToll.size).toBe(3);
	expect(wolvesAtRuin.size).toBe(4);
	expect(raids).toBeGreaterThanOrEqual(1);
	expect(returnedFood).toBeGreaterThan(0);
	expect(sim.snapshot().food.tollPost).toBeLessThan(initial.food.tollPost);
	expect(crossed).toBeGreaterThan(0);
	expect(travellers.size).toBe(initial.agents.length);
	expect(stopped).toBe(0);
	expect(invalidSteps).toBe(0);
});

test("hungry Dust Teeth pass up hidden or empty stock", () => {
	const sim = createFordSimulation(
		{
			...fordContent,
			village: { ...fordContent.village, stock: { food: 54, visible: false } },
			tollPost: { ...fordContent.tollPost, stock: { food: 0, visible: true } },
		},
		createSeededRandom(42),
	);
	sim.advance(17 * HOUR_MICROSECONDS);
	const raiders = sim
		.snapshot()
		.agents.filter(({ faction }) => faction === "dustTeeth");
	expect(
		raiders.every(
			({ hunger, position }) =>
				hunger >= 16 && distance(position, fordContent.overlook) === 0,
		),
	).toBe(true);
	const events = sim.advance(THREE_DAYS - 17 * HOUR_MICROSECONDS);
	expect(events.some(({ type }) => type === "raidDecided")).toBe(false);
	expect(sim.snapshot().food.raiderCamp).toBe(0);
});

test("fed Dust Teeth leave visible food alone", () => {
	const sim = createFordSimulation(
		{ ...fordContent, raiderCamp: { ...fordContent.raiderCamp, food: 50 } },
		createSeededRandom(42),
	);
	const events = sim.advance(DAY_MICROSECONDS);
	expect(
		events.filter(
			(event) => event.type === "ate" && event.faction === "dustTeeth",
		).length,
	).toBeGreaterThanOrEqual(7);
	expect(events.some(({ type }) => type === "raidDecided")).toBe(false);
	expect(sim.snapshot().food.tollPost).toBe(fordContent.tollPost.stock.food);
});

test("replays the seeded valley and decisions across fractional tick batches", () => {
	const whole = createFordSimulation(fordContent, createSeededRandom(42));
	const split = createFordSimulation(fordContent, createSeededRandom(42));
	const other = createFordSimulation(fordContent, createSeededRandom(43));
	expect(whole.world.sideMeters).toBe(500);
	expect(whole.world.cellMeters * MAP_SIDE).toBe(500);
	expect(whole.world.map).toEqual(split.world.map);
	expect(whole.world.map).not.toEqual(other.world.map);
	const splitAt = 18 * HOUR_MICROSECONDS - 1;

	const first = split.advance(splitAt);
	expect(first.some(({ type }) => type === "raidDecided")).toBe(false);
	expect(split.snapshot().hour).toBe(17);
	const rest = split.advance(THREE_DAYS - splitAt);
	expect([...first, ...rest]).toEqual(whole.advance(THREE_DAYS));
	expect(split.snapshot()).toEqual(whole.snapshot());
});
