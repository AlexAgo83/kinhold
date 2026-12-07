import type { Weapon } from "../sim/combat";
import type { MapPoint } from "../sim/point";

export const gap = (a: MapPoint, b: MapPoint) =>
	Math.hypot(a.x - b.x, a.y - b.y);
/** A point just short of a dog on the way from a member, so the two never share the ground. */
const standoff = 1.1;
export const outside = (dog: MapPoint, from: MapPoint): MapPoint => {
	const length = gap(dog, from);
	if (length <= standoff) return from;
	return {
		x: dog.x + ((from.x - dog.x) / length) * standoff,
		y: dog.y + ((from.y - dog.y) / length) * standoff,
	};
};

/** The weapon a member wields: a blade in a hand or the tool slot; everything else is a fist. */
export const weaponOf = (
	items: readonly { kind: string; at: unknown }[],
): Weapon => {
	const wielded = items
		.filter(
			({ at }) => at === "rightHand" || at === "leftHand" || at === "tool",
		)
		.map(({ kind }) => kind);
	return wielded.includes("sword")
		? "sword"
		: wielded.includes("knife")
			? "knife"
			: "fists";
};
