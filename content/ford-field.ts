import type { CombatPoint } from "../src/sim/combat-types";
import { fordContent } from "./ford";
import { fordEncounter } from "./ford-combat";

const side = fordContent.sideMeters;
const cell = side / 64;
const crossing = Math.round(fordContent.ford.y * cell);
const river = fordContent.ford.x * cell;

function riverCenter(z: number) {
	const distance = z - crossing;
	return (
		river + 19 * Math.sin(distance / 61) * Math.min(1, Math.abs(distance) / 35)
	);
}

export const fordField = {
	side,
	crossing,
	riverCenter,
	landmarks: [
		{ ...fordContent.village.position, kind: "village" },
		{ ...fordContent.tollPost.position, kind: "post" },
		{ ...fordContent.raiderCamp.position, kind: "camp" },
		{ ...fordContent.ruin, kind: "ruin" },
	].map(({ x, y, kind }) => ({ x: x * cell, z: y * cell, kind })),
};

export function fordFieldEncounter() {
	const encounter = fordEncounter(true);
	const position = ({ x, y }: CombatPoint) => ({
		x: x + river - 24,
		y: y + crossing - 8,
	});
	return {
		...encounter,
		width: side,
		height: side,
		rise: encounter.rise.map(position),
		fighters: encounter.fighters.map((fighter) => ({
			...fighter,
			...position(fighter),
			x: position(fighter).x + (fighter.side === "raiders" ? 13 : 0),
		})),
		canWalk: ({ x, y }: CombatPoint) =>
			Math.abs(y - crossing) <= 4 || Math.abs(x - riverCenter(y)) >= 3,
		waypoint(from: CombatPoint, to: CombatPoint) {
			const east = (point: CombatPoint) => point.x >= riverCenter(point.y);
			if (east(from) === east(to)) return to;
			if (Math.abs(from.y - crossing) <= 4 && Math.abs(to.y - crossing) <= 4)
				return to;
			if (from.y !== crossing)
				return { x: river + (east(from) ? 5 : -5), y: crossing };
			return { x: river + (east(to) ? 5 : -5), y: crossing };
		},
	};
}
