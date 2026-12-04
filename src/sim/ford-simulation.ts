import { createFixedTimestep } from "./fixed-timestep.ts";
import { createFordWorld, type FordContent } from "./ford-world.ts";
import { findRoute } from "./pathfinding.ts";
import { distance, type Position, randomIndex } from "./world-map.ts";

export const FORD_TICK_MICROSECONDS = 500_000;
export const TICKS_PER_HOUR = 40;
export const HOURS_PER_DAY = 24;
export const DAY_TICKS = TICKS_PER_HOUR * HOURS_PER_DAY;
const MEAL_HUNGER = 8;
const RAID_HUNGER = 16;
const SCOUT_RANGE = 24;

type Faction = "village" | "dustTeeth" | "wolves";
type Activity = "rest" | "work" | "scout" | "raid" | "return" | "hunt";
export type RaidSite = "village" | "tollPost";

type Agent = {
	id: number;
	faction: Faction;
	position: Position;
	destination: Position;
	hunger: number;
	activity: Activity;
	route: readonly Position[];
	nextStep: number;
};

export type RaidCandidate = {
	type: "raidDecided";
	tick: number;
	target: RaidSite;
	hunger: number;
	visibleFood: number;
	distance: number;
};

type FordEvent =
	| { type: "ate"; tick: number; agentId: number; faction: Faction }
	| RaidCandidate
	| { type: "lootReturned"; tick: number; target: RaidSite; food: number };

type DirectedFord = {
	readonly awaitingRaid: boolean;
	wolfTrail(): Position | undefined;
	raidCanLoot(): boolean | undefined;
	raid(
		tick: number,
		candidate: () => RaidCandidate | undefined,
	): RaidCandidate | undefined;
};

export function createFordSimulation(
	content: FordContent,
	random: () => number,
	director: DirectedFord,
) {
	const world = createFordWorld(content, random);
	const paths = new Map<string, readonly Position[]>();
	const stores = {
		village: { ...content.village.stock },
		tollPost: { ...content.tollPost.stock },
		raiderCamp: { food: content.raiderCamp.food },
	};
	const agents: Agent[] = [];
	const villagerGroups = content.villagerGroups.map(
		({ count, workplace, harvest }) => ({
			members: spawn(count, "village", content.village.position),
			workplace,
			harvest,
		}),
	);
	const raiders = spawn(
		content.raiderCount,
		"dustTeeth",
		content.raiderCamp.position,
	);
	const wolves = spawn(content.wolfCount, "wolves", content.wolfDen);
	let raid: { target: RaidSite; food: number } | undefined;
	let events: FordEvent[] = [];
	let tick = 0;
	const step = createFixedTimestep(FORD_TICK_MICROSECONDS, advanceTick);

	function spawn(count: number, faction: Faction, home: Position) {
		return Array.from({ length: count }, () => {
			const agent: Agent = {
				id: agents.length,
				faction,
				position: home,
				destination: home,
				hunger: randomIndex(random, MEAL_HUNGER),
				activity: "rest",
				route: [],
				nextStep: 0,
			};
			agents.push(agent);
			return agent;
		});
	}

	function send(
		group: readonly Agent[],
		destination: Position,
		activity: Activity,
	) {
		for (const agent of group) {
			const { x, y } = agent.position;
			const key = `${x},${y}:${destination.x},${destination.y}`;
			let route = paths.get(key);
			if (!route) {
				route = findRoute(world.map, agent.position, destination);
				paths.set(key, route);
			}
			agent.destination = destination;
			agent.activity = activity;
			agent.route = route;
			agent.nextStep = 0;
		}
	}

	function eat(agent: Agent) {
		if (agent.hunger < MEAL_HUNGER) return;
		const { position, faction } = agent;
		if (faction === "wolves") {
			if (distance(position, content.huntingGround) !== 0) return;
		} else {
			const site = faction === "village" ? "village" : "raiderCamp";
			const home =
				site === "village"
					? content.village.position
					: content.raiderCamp.position;
			if (distance(position, home) !== 0 || stores[site].food === 0) return;
			stores[site].food--;
		}
		agent.hunger -= MEAL_HUNGER;
		events.push({ type: "ate", tick, agentId: agent.id, faction });
	}

	function raidCandidate() {
		const scout = raiders[0];
		if (tick < 3 * DAY_TICKS || scout?.activity !== "scout" || raid) return;
		const hunger =
			raiders.reduce((sum, agent) => sum + agent.hunger, 0) / raiders.length;
		let best: RaidCandidate | undefined;
		let bestScore = 0;
		if (hunger < RAID_HUNGER) return;
		for (const target of ["village", "tollPost"] as const) {
			const range = distance(scout.position, content[target].position);
			const stock = stores[target];
			if (!stock.visible || range > SCOUT_RANGE) continue;
			const score = (stock.food * hunger) / Math.max(1, range);
			if (score <= bestScore) continue;
			bestScore = score;
			best = {
				type: "raidDecided",
				tick,
				target,
				hunger,
				visibleFood: stock.food,
				distance: range,
			};
		}
		return best;
	}

	function launchRaid(candidate: RaidCandidate) {
		raid = { target: candidate.target, food: 0 };
		events.push(candidate);
		send(raiders, content[candidate.target].position, "raid");
	}

	function finishRaidLeg() {
		const leader = raiders[0];
		if (!raid || !leader || leader.nextStep < leader.route.length) return;
		if (leader.activity === "raid") {
			const stock = stores[raid.target];
			const canLoot = director.raidCanLoot();
			if (canLoot === undefined) return;
			raid.food = canLoot ? Math.min(stock.food, raiders.length) : 0;
			stock.food -= raid.food;
			send(raiders, content.raiderCamp.position, "return");
		} else if (leader.activity === "return") {
			stores.raiderCamp.food += raid.food;
			events.push({ type: "lootReturned", tick, ...raid });
			raid = undefined;
			send(raiders, content.raiderCamp.position, "rest");
			for (const agent of raiders) eat(agent);
		}
	}

	function startHour(hour: number) {
		for (const agent of agents)
			agent.hunger = Math.min(HOURS_PER_DAY, agent.hunger + 1);
		if (hour === 0) send(wolves, content.huntingGround, "hunt");
		if (hour === 1) {
			const trail = director.wolfTrail();
			if (trail) send(wolves, trail, "hunt");
		}
		if (hour === 6) send(wolves, content.wolfDen, "rest");
		if (hour === 8) {
			for (const { members, workplace } of villagerGroups)
				send(members, workplace, "work");
			if (!raid) send(raiders, content.overlook, "scout");
		}
		if (hour === 12) {
			for (const { members, workplace, harvest } of villagerGroups) {
				for (const agent of members) {
					if (distance(agent.position, workplace) === 0)
						stores.village.food += harvest;
				}
			}
		}
		if (hour === 18) {
			for (const { members } of villagerGroups)
				send(members, content.village.position, "rest");
			send(wolves, content.ruin, "hunt");
		}
	}

	function advanceTick(currentTick: number) {
		tick = currentTick;
		const newHour = tick % TICKS_PER_HOUR === 0;
		if (newHour) startHour(Math.floor(tick / TICKS_PER_HOUR) % HOURS_PER_DAY);

		const awaiting = director.awaitingRaid;
		const candidate = director.raid(tick, raidCandidate);
		if (candidate) launchRaid(candidate);
		else if (
			raiders[0]?.activity === "scout" &&
			!director.awaitingRaid &&
			(awaiting || tick % DAY_TICKS === 18 * TICKS_PER_HOUR)
		)
			send(raiders, content.raiderCamp.position, "rest");

		for (const agent of agents) {
			const position = agent.route[agent.nextStep];
			if (position) {
				agent.position = position;
				agent.nextStep++;
			}
			if (newHour || (position && agent.nextStep === agent.route.length))
				eat(agent);
		}

		finishRaidLeg();
	}

	return {
		world,
		packNear(trail: Position) {
			const pack = wolves.filter(
				({ activity, hunger, position }) =>
					activity === "hunt" && hunger > 0 && distance(position, trail) <= 3,
			);
			return pack.map(({ position, hunger }) => ({
				position: { ...position },
				hunger,
			}));
		},
		hamletRations(needed: number) {
			const given = Math.min(needed, Math.max(0, stores.village.food - 18));
			stores.village.food -= given;
			return given;
		},
		tollSupplies(help: boolean) {
			const food = Math.min(3, stores.tollPost.food);
			stores.tollPost.food -= food;
			if (help) stores.village.food += food;
			return food;
		},
		advance(elapsedMicroseconds: number): readonly FordEvent[] {
			events = [];
			step(elapsedMicroseconds);
			return events;
		},
		snapshot() {
			return {
				tick,
				day: Math.floor(tick / DAY_TICKS) + 1,
				hour: Math.floor(tick / TICKS_PER_HOUR) % HOURS_PER_DAY,
				food: {
					village: stores.village.food,
					tollPost: stores.tollPost.food,
					raiderCamp: stores.raiderCamp.food,
				},
				agents: agents.map(
					({ id, faction, hunger, activity, position, destination }) => ({
						id,
						faction,
						hunger,
						activity,
						position: { ...position },
						destination: { ...destination },
					}),
				),
			};
		},
	};
}
