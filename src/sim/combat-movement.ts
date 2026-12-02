import { BREAK, range } from "./combat-rules.ts";
import type {
	CombatPoint,
	CombatSetup,
	Fighter,
	Formation,
} from "./combat-types.ts";

const directions = [-1, 0, 1].flatMap((x) =>
	[-1, 0, 1].filter((y) => x !== 0 || y !== 0).map((y) => ({ x, y })),
);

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
) {
	return directions
		.map(({ x, y }) => ({ x: fighter.x + x, y: fighter.y + y }))
		.filter(
			(point) =>
				point.x >= 0 &&
				point.x < width &&
				point.y >= 0 &&
				point.y < height &&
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
	const legBroken = (["leftLeg", "rightLeg"] as const).some(
		(leg) => fighter.wounds[leg] >= BREAK && !fighter.splinted?.includes(leg),
	);
	if (tick % (legBroken ? 9 : 3) !== fighter.id % (legBroken ? 9 : 3)) return;
	const allies = fighters.filter(
		(other) =>
			other !== fighter && other.side === fighter.side && active(other),
	);
	const score = (point: CombatPoint) => {
		const spacing =
			formation === "loose"
				? allies.filter((ally) => range(ally, point) <= 1).length
				: Math.abs(point.y - fighter.y);
		return (backwards ? -1 : 1) * 8 * range(point, target) + spacing;
	};
	let best: CombatPoint = fighter;
	for (const point of stepChoices(
		fighter,
		fighters,
		setup.width,
		setup.height,
	)) {
		if (score(point) < score(best)) best = point;
	}
	Object.assign(fighter, { x: best.x, y: best.y });
}
