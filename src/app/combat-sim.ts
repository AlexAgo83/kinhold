import type { Stance, Weapon } from "../sim/combat";
import { startingProfile } from "../sim/field-character";
import { fieldOrders, gaitPace } from "../sim/field-orders";
import { REAL_PER_SIMULATION } from "../sim/game-clock";
import {
	bandits,
	type Dog,
	ditchdogs,
	type Prey,
	reach,
	stepPack,
} from "../sim/pack";
import { seededRandom } from "../sim/random";
import { memberAim, memberGoals } from "./region-pack-goals";

/** A camp of members (the company) or of hostiles, as the Studio's Combat tab sets it. */
export type SimCamp = {
	count: number;
	weapon: Weapon;
	melee: number;
	stance: Stance;
};

export type HostileKind = "bandit" | "wolf" | "mixed";

export type SimConfig = {
	company: SimCamp;
	hostile: SimCamp & { kind: HostileKind };
	seed: number;
	/** Metres between the two lines at the start. */
	distance: number;
};

export const simStep = 0.1;
const gap = 2.2;

export const defaultSim = (): SimConfig => ({
	company: { count: 10, weapon: "sword", melee: 40, stance: "attack" },
	hostile: {
		count: 10,
		weapon: "knife",
		melee: 30,
		stance: "attack",
		kind: "bandit",
	},
	seed: 4242,
	distance: 14,
});

/** What a fight has shown so far: the numbers the Combat tab reads out. */
export type SimReadout = {
	seconds: number;
	companyStanding: number;
	hostileStanding: number;
	/** Times a fighter turned to another opponent. */
	switches: number;
	/** The longest time a fighter spent away from its opponent without closing on it. */
	circling: number;
	/** The smallest distance between two living bodies. */
	overlap: number;
	/** Distinct opponents faced, summed over both camps. */
	duels: number;
	/** Damage points dealt by each camp. */
	companyDamage: number;
	hostileDamage: number;
	over: boolean;
	winner?: "company" | "hostile";
};

const line = (count: number, y: number) => (index: number) => ({
	x: (index - (count - 1) / 2) * gap,
	y,
});

const hostiles = (config: SimConfig): Dog[] => {
	const { count, kind, melee, weapon } = config.hostile;
	const place = line(count, config.distance);
	const base = (index: number): Dog => {
		const asBandit = kind === "bandit" || (kind === "mixed" && index % 2 === 0);
		const dog = asBandit
			? bandits({ x: 0, y: 0 }, config.seed, count)[index]
			: ditchdogs({ x: 0, y: 0 }, count)[index];
		return {
			...(dog as Dog),
			...place(index),
			melee: Math.max(1, Math.round(melee / 5)),
			...(asBandit ? { weapon } : {}),
		};
	};
	return Array.from({ length: count }, (_, index) => base(index));
};

/** A fight between a company and a pack, stepped a tenth of a second at a time as the session does. */
export function combatSim(config: SimConfig) {
	const pace = gaitPace.walk * REAL_PER_SIMULATION;
	const place = line(config.company.count, 0);
	const members: Prey[] = Array.from(
		{ length: config.company.count },
		(_, index) => {
			const profile = startingProfile(10 + index, "thistlewake", "scout");
			profile.wounds = [];
			for (const part of Object.keys(
				profile.health,
			) as (keyof typeof profile.health)[])
				profile.health[part] = 100;
			profile.stats.melee.level = config.company.melee;
			return {
				...place(index),
				profile,
				weapon: config.company.weapon,
				stance: config.company.stance,
				down: false,
				pace,
			};
		},
	);
	const dogs = hostiles(config);
	const orders = members.map(() => fieldOrders());
	const aim = memberAim();
	const random = seededRandom(config.seed);
	const next = members.map(() => 0);
	const stances = members.map(() => config.company.stance);
	const away = new Map<object, { time: number; gap: number }>();
	const faced = new Map<object, Set<unknown>>();
	const last = new Map<object, unknown>();
	const hostileHealth = dogs.map((dog) => dog.health);
	let clock = 0;
	let switches = 0;
	let circling = 0;
	let overlap = Number.POSITIVE_INFINITY;
	let companyDamage = 0;
	let hostileDamage = 0;

	const standingMembers = () => members.filter((member) => !member.down).length;
	const standingDogs = () =>
		dogs.filter((dog) => dog.state !== "dead" && dog.state !== "gone").length;
	const livingDog = (dog: Dog) => dog.state !== "dead" && dog.state !== "gone";

	function note(body: object, opponent: unknown) {
		if (!opponent) return;
		if (last.has(body) && last.get(body) !== opponent) switches += 1;
		last.set(body, opponent);
		const seen = faced.get(body) ?? new Set();
		seen.add(opponent);
		faced.set(body, seen);
	}

	function step(dt = simStep) {
		clock += dt;
		aim.clock = clock;
		for (const [index, member] of members.entries()) {
			const dog = aim.targets.get(index);
			member.target = dog ? dogs.indexOf(dog) : undefined;
		}
		const events = stepPack(dogs, members, clock, dt, random, 12, next);
		for (const event of events)
			if (event.type === "bite" && event.lost) {
				hostileDamage += event.lost;
				const threat = aim.threat.get(event.member) ?? {};
				threat[event.dog] = (threat[event.dog] ?? 0) + event.lost;
				aim.threat.set(event.member, threat);
				aim.hits.set(event.member, clock);
			}
		dogs.forEach((dog, index) => {
			const lost = (hostileHealth[index] ?? dog.health) - dog.health;
			if (lost > 0) companyDamage += lost;
			hostileHealth[index] = dog.health;
		});
		memberGoals(
			dogs,
			members,
			stances,
			(index) => members[index]?.down ?? true,
			() => pace,
			aim,
		).forEach((goal, index) => {
			const member = members[index] as Prey;
			if (goal && Math.hypot(goal.x - member.x, goal.y - member.y) > 0.2)
				orders[index]?.add(goal, "move", false);
			const moved = orders[index]?.advance(
				dt * 1000,
				member,
				() => true,
				() => {},
			).point;
			if (moved) Object.assign(member, moved);
		});
		const fighters = [
			...dogs.filter(livingDog).map((dog) => ({
				body: dog as Dog | Prey,
				on: dog.prey === undefined ? undefined : members[dog.prey],
			})),
			...members.flatMap((member, index) =>
				member.down
					? []
					: [{ body: member as Dog | Prey, on: aim.targets.get(index) }],
			),
		];
		for (const { body, on } of fighters) {
			note(body, on);
			if (!on) continue;
			const distance = Math.hypot(on.x - body.x, on.y - body.y);
			const previous = away.get(body);
			if (distance <= reach(false) + 0.4) away.delete(body);
			else if (!previous || distance < previous.gap - 0.2 * dt)
				away.set(body, { time: 0, gap: distance });
			else {
				previous.time += dt;
				previous.gap = Math.min(previous.gap, distance);
				circling = Math.max(circling, previous.time);
			}
		}
		for (let a = 0; a < fighters.length; a++)
			for (let b = a + 1; b < fighters.length; b++) {
				const one = fighters[a]?.body;
				const two = fighters[b]?.body;
				if (one && two)
					overlap = Math.min(overlap, Math.hypot(one.x - two.x, one.y - two.y));
			}
	}

	function readout(): SimReadout {
		const companyStanding = standingMembers();
		const hostileStanding = standingDogs();
		const over = companyStanding === 0 || hostileStanding === 0;
		return {
			seconds: clock,
			companyStanding,
			hostileStanding,
			switches,
			circling,
			overlap: Number.isFinite(overlap) ? overlap : 0,
			duels: [...faced.values()].reduce((sum, set) => sum + set.size, 0),
			companyDamage: Math.round(companyDamage),
			hostileDamage: Math.round(hostileDamage),
			over,
			winner: over ? (companyStanding > 0 ? "company" : "hostile") : undefined,
		};
	}

	return { members, dogs, aim, step, readout };
}

/** Plays a fight out, up to `limit` seconds, and reads it. */
export function playOut(config: SimConfig, limit = 120) {
	const sim = combatSim(config);
	while (sim.readout().seconds < limit && !sim.readout().over) sim.step();
	return sim.readout();
}

/** Plays `fights` fights, each from the next seed, and sums them up. */
export function batch(config: SimConfig, fights: number, limit = 120) {
	let wins = 0;
	let seconds = 0;
	for (let index = 0; index < fights; index++) {
		const result = playOut({ ...config, seed: config.seed + index }, limit);
		if (result.winner === "company") wins += 1;
		seconds += result.seconds;
	}
	return { winRate: wins / fights, meanSeconds: seconds / fights };
}
