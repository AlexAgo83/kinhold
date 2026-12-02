import { resolveBand } from "./combat-fighter.ts";
import { BREAK, range } from "./combat-rules.ts";
import type {
	CombatEvent,
	CombatPoint,
	CombatSetup,
	Fighter,
	Formation,
	Side,
} from "./combat-types.ts";

const directions = [-1, 0, 1].flatMap((x) =>
	[-1, 0, 1].filter((y) => x !== 0 || y !== 0).map((y) => ({ x, y })),
);

export function face(fighter: Fighter, target: CombatPoint) {
	fighter.facing = {
		x: Math.sign(target.x - fighter.x),
		y: Math.sign(target.y - fighter.y),
	};
}

export function active(fighter: Fighter) {
	return (
		fighter.phase !== "down" &&
		fighter.morale !== "yield" &&
		fighter.morale !== "rout"
	);
}

export function stepChoices(
	fighter: Fighter,
	fighters: readonly Fighter[],
	width: number,
	height: number,
	canWalk?: CombatSetup["canWalk"],
) {
	return directions
		.map(({ x, y }) => ({ x: fighter.x + x, y: fighter.y + y }))
		.filter(
			(point) =>
				point.x >= 0 &&
				point.x < width &&
				point.y >= 0 &&
				point.y < height &&
				(canWalk?.(point) ?? true) &&
				!fighters.some(
					(other) =>
						other.phase !== "down" &&
						other.morale !== "yield" &&
						range(point, other) === 0,
				),
		);
}

export function move(
	fighter: Fighter,
	target: Fighter,
	fighters: readonly Fighter[],
	setup: CombatSetup,
	formation: Formation,
	tick: number,
	backwards = false,
) {
	if (!canStep(fighter, tick)) return;
	const allies = fighters.filter(
		(other) =>
			other !== fighter && other.side === fighter.side && active(other),
	);
	const destination = backwards
		? target
		: (setup.waypoint?.(fighter, target) ?? target);
	const score = (point: CombatPoint) => {
		const spacing =
			formation === "loose"
				? allies.filter((ally) => range(ally, point) <= 1).length
				: Math.abs(point.y - fighter.y);
		return (backwards ? -1 : 1) * 8 * range(point, destination) + spacing;
	};
	let best: CombatPoint = fighter;
	for (const point of stepChoices(
		fighter,
		fighters,
		setup.width,
		setup.height,
		setup.canWalk,
	)) {
		if (score(point) < score(best)) best = point;
	}
	Object.assign(fighter, { x: best.x, y: best.y });
}

function canStep(fighter: Fighter, tick: number) {
	const legBroken = (["leftLeg", "rightLeg"] as const).some(
		(leg) => fighter.wounds[leg] >= BREAK && !fighter.splinted?.includes(leg),
	);
	const interval = legBroken ? 9 : 3;
	return tick % interval === fighter.id % interval;
}

export function moveToward(
	fighter: Fighter,
	target: CombatPoint,
	fighters: readonly Fighter[],
	setup: CombatSetup,
	tick: number,
	stopWithin: number,
	direct: boolean,
) {
	if (!canStep(fighter, tick) || range(fighter, target) <= stopWithin) return;
	const destination = direct
		? target
		: (setup.waypoint?.(fighter, target) ?? target);
	const distance = (point: CombatPoint) =>
		Math.hypot(point.x - destination.x, point.y - destination.y);
	let best: CombatPoint = fighter;
	for (const point of stepChoices(
		fighter,
		fighters,
		setup.width,
		setup.height,
		setup.canWalk,
	)) {
		if (distance(point) < distance(best)) best = point;
	}
	fighter.x = best.x;
	fighter.y = best.y;
}

export function rallyFighters(
	fighters: readonly Fighter[],
	side: Side,
	tick: number,
) {
	const leader = fighters.find(
		(fighter) => fighter.side === side && fighter.leader && active(fighter),
	);
	const rallies: CombatEvent[] = [];
	if (!leader) return rallies;
	for (const fighter of fighters) {
		if (
			fighter.side !== side ||
			fighter.morale !== "breaking" ||
			range(leader, fighter) > 3
		)
			continue;
		fighter.resolve = 45;
		fighter.morale = "shaken";
		rallies.push({
			type: "resolve",
			target: fighter.id,
			tick,
			morale: "shaken",
			cause: "leaderNearby",
		});
	}
	return rallies;
}

export function regroup(fighter: Fighter) {
	fighter.phase = "idle";
	fighter.until = 0;
	fighter.target = undefined;
	fighter.morale = resolveBand(Math.max(60, fighter.resolve));
	fighter.resolve = Math.max(60, fighter.resolve);
	fighter.wounds.head = Math.min(fighter.wounds.head, BREAK - 1);
	fighter.wounds.torso = Math.min(fighter.wounds.torso, 94);
	fighter.bleeding = 0;
	fighter.bloodLoss = 0;
}
