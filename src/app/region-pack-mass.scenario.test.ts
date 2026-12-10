import { expect, test } from "vitest";
import { partFigure } from "../render/member-spread";
import { strikeInterval } from "../sim/combat";
import { startingProfile } from "../sim/field-character";
import { fieldOrders, gaitPace } from "../sim/field-orders";
import { REAL_PER_SIMULATION } from "../sim/game-clock";
import { bandits, type Dog, type Prey, reach, stepPack } from "../sim/pack";
import type { MapPoint } from "../sim/point";
import { seededRandom } from "../sim/random";
import { memberAim, memberGoals } from "./region-pack-goals";

const count = 10;
const step = 0.1;
/**
 * Where the raiders start, 12 to 16 m off the members' line: in a line facing it, or in one clump off to one
 * side, where the nearest-first choice of old piled them onto the members at that end.
 */
const layouts = {
	facing: (index: number) => ({
		x: index * 2.4 - 0.9,
		y: 16 + (index % 2) * 1.8,
	}),
	clump: (index: number) => ({
		x: 18 + (index % 4) * 1.6,
		y: 12 + Math.floor(index / 4) * 1.6,
	}),
};

/**
 * Ten members against ten raiders, played a tenth of a second at a time as the session does: the raiders step,
 * then each member is steered by `memberGoals` and walks on its own orders. Every fighter's state is followed:
 * whether it is in reach of its opponent, and how long it has been away from it without closing on it.
 */
function massFight(layout: keyof typeof layouts, seconds: number) {
	const pace = gaitPace.walk * REAL_PER_SIMULATION;
	const members: Prey[] = Array.from({ length: count }, (_, index) => ({
		x: index * 2.2,
		y: 0,
		profile: startingProfile(10 + index, "thistlewake", "scout"),
		weapon: "knife",
		stance: "attack",
		down: false,
		pace,
	}));
	const orders = members.map(() => fieldOrders());
	const dogs: Dog[] = bandits({ x: 0, y: 0 }, 1, count).map((dog, index) => ({
		...dog,
		...layouts[layout](index),
		health: 400,
		maxHealth: 400,
	}));
	const aim = memberAim();
	const random = seededRandom(5);
	const next = members.map(() => 0);
	const stances = members.map(() => "attack" as const);
	let engagedAt: number | undefined;
	let closest = { gap: Number.POSITIVE_INFINITY, kind: "", at: 0 };
	let pairings = { hostiles: 0, members: 0 };
	const away = new Map<object, { time: number; gap: number }>();
	let longestAway = 0;
	const figures = members.map((member) => ({
		position: { x: member.x, z: member.y },
		isEnabled: () => true,
	}));
	const drawnFrom = members.map(({ x, y }) => ({ x, y }));
	for (let clock = step; clock <= seconds + 1e-9; clock += step) {
		aim.clock = clock;
		for (const [index, member] of members.entries()) {
			const dog = aim.targets.get(index);
			member.target = dog ? dogs.indexOf(dog) : undefined;
		}
		stepPack(dogs, members, clock, step, random, 12, next);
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
				step * 1000,
				member,
				() => true,
				() => {},
			).point;
			if (moved) Object.assign(member, moved);
		});
		// Who is on whom, and whether each is in reach of its opponent or closing on it.
		const fighters = [
			...dogs.map((dog) => ({
				body: dog,
				on: dog.prey === undefined ? undefined : members[dog.prey],
				reach: reach(false),
			})),
			...members.map((member, index) => {
				const dog = aim.targets.get(index);
				return { body: member, on: dog, reach: reach(false) };
			}),
		];
		const living = (body: Dog | Prey) =>
			"state" in body ? body.state !== "dead" : !body.down;
		let everyone = true;
		for (const { body, on, reach: near } of fighters) {
			if (!living(body)) continue;
			if (!on) {
				everyone = false;
				continue;
			}
			const distance = Math.hypot(on.x - body.x, on.y - body.y);
			const inReach = distance <= near + 0.4;
			if (!inReach) everyone = false;
			const last = away.get(body);
			if (inReach) away.delete(body);
			else if (!last || distance < last.gap - 0.2 * step)
				away.set(body, { time: 0, gap: distance });
			else {
				last.time += step;
				last.gap = Math.min(last.gap, distance);
				longestAway = Math.max(longestAway, last.time);
			}
		}
		if (everyone && engagedAt === undefined) engagedAt = clock;
		// A hunter doubled on one member while closing moves on at the next blow it takes from another: the pairs
		// are read one sword interval after everyone is engaged, so a first blow missed by a roll does not count.
		if (
			engagedAt !== undefined &&
			clock <= engagedAt + strikeInterval("sword")
		) {
			pairings = {
				hostiles: new Set(dogs.map((dog) => dog.prey)).size,
				members: new Set(aim.targets.values()).size,
			};
		}
		// Members are drawn as the view draws them: each figure follows its member and parts from the others
		// (`partFigure`); hostiles stand where the fight puts them.
		members.forEach((member, index) => {
			const figure = figures[index] as (typeof figures)[number];
			figure.position.x += member.x - (drawnFrom[index]?.x ?? member.x);
			figure.position.z += member.y - (drawnFrom[index]?.y ?? member.y);
			drawnFrom[index] = { x: member.x, y: member.y };
			partFigure(figure as never, figures as never);
		});
		// Hostiles keep apart from each other and from members where the fight puts them (`separate`); members
		// from each other as their figures are drawn.
		const standingDogs = dogs.filter((dog) => dog.state !== "dead");
		const standingMembers = members.filter((member) => !member.down);
		const drawn = figures
			.filter((_, index) => !members[index]?.down)
			.map(({ position }) => ({ x: position.x, y: position.z }));
		const pairs: [MapPoint, MapPoint, string][] = [];
		for (const [a, dog] of standingDogs.entries()) {
			for (const other of standingDogs.slice(a + 1))
				pairs.push([dog, other, "hostiles"]);
			for (const member of standingMembers)
				pairs.push([dog, member, "hostile and member"]);
		}
		for (const [a, figure] of drawn.entries())
			for (const other of drawn.slice(a + 1))
				pairs.push([figure, other, "members"]);
		for (const [first, second, kind] of pairs) {
			const d = Math.hypot(first.x - second.x, first.y - second.y);
			if (d < closest.gap) closest = { gap: d, kind, at: clock };
		}
	}
	return { engagedAt, closest, pairings, longestAway };
}

test.each(Object.keys(layouts) as (keyof typeof layouts)[])(
	"ten against ten (%s): everyone is engaged with an opponent of their own, nobody circles or idles, no bodies sink into each other",
	(layout) => {
		const { engagedAt, closest, pairings, longestAway } = massFight(layout, 14);
		expect(engagedAt).toBeDefined();
		expect(engagedAt).toBeLessThanOrEqual(8);
		expect(pairings).toEqual({ hostiles: count, members: count });
		expect(longestAway).toBeLessThanOrEqual(3);
		expect(
			closest.gap,
			`${closest.kind} at ${closest.at.toFixed(1)} s`,
		).toBeGreaterThanOrEqual(0.5);
	},
);
