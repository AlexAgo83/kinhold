import { createFactions, FACTION_COUNT, resolveFactions } from "./factions.ts";
import { createFixedTimestep } from "./fixed-timestep.ts";
import { findRegionRoute, findRoute } from "./pathfinding.ts";
import {
	cellInRegion,
	createWorldMap,
	distance,
	MAP_SIDE,
	type Position,
	REGION_SIDE,
	randomIndex,
	regionOf,
	worldPosition,
} from "./world-map.ts";

export const TICK_SECONDS = 10;
export const TICK_MICROSECONDS = TICK_SECONDS * 1_000_000;
export const FACTION_PERIOD_TICKS = (3 * 60 * 60) / TICK_SECONDS;
export const STUCK_SECONDS = 60;
const BUBBLE_RADIUS = 12;
const ABSTRACT_PERIOD_TICKS = 5;

type Agent = {
	id: number;
	faction: number;
	position: Position;
	goal: Position;
	detailed: boolean;
	route: Position[];
	nextStep: number;
	wait: number;
	stationaryTicks: number;
	maxStationaryTicks: number;
};

function inBubble(position: Position, player: Position): boolean {
	return distance(position, player) <= BUBBLE_RADIUS;
}

function copyPlayers(players: readonly Position[]): Position[] {
	if (players.length < 1 || players.length > 4) {
		throw new RangeError("Expected one to four player positions.");
	}
	return players.map(({ x, y }) => {
		if (
			!Number.isInteger(x) ||
			!Number.isInteger(y) ||
			x < 0 ||
			y < 0 ||
			x >= MAP_SIDE ||
			y >= MAP_SIDE
		) {
			throw new RangeError("Player position must be a cell on the map.");
		}
		return { x, y };
	});
}

function nextGoal(position: Position, random: () => number): Position {
	const current = position.y * MAP_SIDE + position.x;
	const draw = randomIndex(random, MAP_SIDE ** 2 - 1);
	const index = draw >= current ? draw + 1 : draw;
	return { x: index % MAP_SIDE, y: Math.floor(index / MAP_SIDE) };
}

export function createSimulation(
	agentCount: number,
	initialPlayers: readonly Position[],
	random: () => number,
	planRoute = findRoute,
) {
	if (!Number.isSafeInteger(agentCount) || agentCount < 1) {
		throw new RangeError("Agent count must be a positive integer.");
	}
	const players = copyPlayers(initialPlayers);
	const map = createWorldMap(random);
	const agents: Agent[] = Array.from({ length: agentCount }, (_, id) => {
		const position = {
			x: randomIndex(random, MAP_SIDE),
			y: randomIndex(random, MAP_SIDE),
		};
		return {
			id,
			faction: id % FACTION_COUNT,
			position,
			goal: nextGoal(position, random),
			detailed: players.some((player) => inBubble(position, player)),
			route: [],
			nextStep: 0,
			wait: 0,
			stationaryTicks: 0,
			maxStationaryTicks: 0,
		};
	});
	const state = {
		version: 1,
		tick: 0,
		map,
		agents,
		factions: createFactions(agentCount),
		players,
		promotions: 0,
		demotions: 0,
		completedJourneys: 0,
	};

	function classify(agent: Agent) {
		const detailed = state.players.some((player) =>
			inBubble(agent.position, player),
		);
		if (detailed === agent.detailed) return;
		agent.detailed = detailed;
		if (detailed) state.promotions++;
		else state.demotions++;
		agent.route = [];
		agent.nextStep = 0;
		agent.wait = 0;
	}

	function moveDetailed(agent: Agent) {
		if (agent.wait > 0) {
			agent.wait--;
			return;
		}
		if (agent.nextStep === agent.route.length) {
			agent.route = planRoute(map, agent.position, agent.goal);
			agent.nextStep = 0;
		}
		const step = agent.route[agent.nextStep];
		if (!step) return;
		agent.nextStep++;
		agent.position = step;
		const terrainCost =
			map.regions[regionOf(step)]?.terrain[cellInRegion(step)];
		if (terrainCost === undefined)
			throw new RangeError("Route step must be on the map.");
		agent.wait = terrainCost - 1;
	}

	function moveAbstract(agent: Agent, tick: number) {
		// Keep the coarse movement interval bounded across changes in detail level.
		if (
			(tick + agent.id) % ABSTRACT_PERIOD_TICKS !== 0 &&
			agent.stationaryTicks < ABSTRACT_PERIOD_TICKS - 1
		) {
			return;
		}
		const goalRegion = regionOf(agent.goal);
		const next = findRegionRoute(map, regionOf(agent.position), goalRegion)[0];
		// Sample a representative cell in the next region of the journey.
		agent.position =
			next === undefined || next === goalRegion
				? agent.goal
				: worldPosition(next, randomIndex(random, REGION_SIDE ** 2));
	}

	const advance = createFixedTimestep(TICK_MICROSECONDS, (tick) => {
		state.tick = tick;
		for (const agent of agents) {
			const previous = agent.position;
			if (distance(previous, agent.goal) === 0) {
				state.completedJourneys++;
				agent.goal = nextGoal(previous, random);
			}
			if (agent.detailed) moveDetailed(agent);
			else moveAbstract(agent, tick);
			agent.stationaryTicks =
				distance(previous, agent.position) === 0
					? agent.stationaryTicks + 1
					: 0;
			agent.maxStationaryTicks = Math.max(
				agent.maxStationaryTicks,
				agent.stationaryTicks,
			);
			classify(agent);
		}
		if (tick % FACTION_PERIOD_TICKS === 0) {
			resolveFactions(state.factions, map.regions.length, random);
		}
	});

	function setPlayers(players: readonly Position[]) {
		state.players = copyPlayers(players);
		for (const agent of agents) classify(agent);
	}

	function bubbleSnapshot(playerIndex: number) {
		const center = state.players[playerIndex];
		if (!center) throw new RangeError("Unknown player.");
		return {
			version: state.version,
			tick: state.tick,
			center,
			agents: agents
				.filter((agent) => inBubble(agent.position, center))
				.map(({ id, faction, position }) => ({ id, faction, ...position })),
		};
	}

	return { state, advance, setPlayers, bubbleSnapshot };
}
