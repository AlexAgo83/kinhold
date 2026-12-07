import type { Dog } from "./pack";
import type { MapPoint } from "./point";

/** Closest two bodies stand, centre to centre, in metres. */
export const spacing = 0.8;
/** Fastest a body is shoved aside, in metres a second, so a crowd parts instead of jumping. */
const shove = 3;
/** Spreads bodies that share one spot around a stable turn, as sunflower seeds are laid out. */
const goldenTurn = Math.PI * (3 - Math.sqrt(5));

const standing = (dog: Dog) =>
	dog.state !== "dead" && dog.state !== "gone" && dog.state !== "flee";

/** The way from `from` to `to`, or a stable bearing of `turn` when the two share a spot. */
function away(from: MapPoint, to: MapPoint, turn: number) {
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const length = Math.hypot(dx, dy);
	if (length > 1e-6) return { x: dx / length, y: dy / length, length };
	return { x: Math.cos(turn), y: Math.sin(turn), length: 0 };
}

/**
 * Keeps hostiles from standing in one another or in a member: every pair closer than `spacing` is pushed
 * apart, half each between hostiles and all of it on the hostile against a member, who never moves here.
 * Pushes are summed before any is applied, so the order of the list changes nothing, and a push onto
 * ground that cannot be walked is dropped. Fleeing, dead and gone hostiles are left alone.
 */
export function separate(
	dogs: Dog[],
	company: readonly MapPoint[],
	dt: number,
	walkable: (x: number, y: number) => boolean = () => true,
) {
	const pushes = dogs.map(() => ({ x: 0, y: 0 }));
	const turn = (dog: Dog, index: number) => (dog.seed ?? index) * goldenTurn;
	dogs.forEach((dog, index) => {
		if (!standing(dog)) return;
		const push = pushes[index] as MapPoint;
		for (let other = index + 1; other < dogs.length; other++) {
			const next = dogs[other] as Dog;
			if (!standing(next)) continue;
			const way = away(dog, next, turn(dog, index) + turn(next, other));
			if (way.length >= spacing) continue;
			const half = (spacing - way.length) / 2;
			const pushed = pushes[other] as MapPoint;
			push.x -= way.x * half;
			push.y -= way.y * half;
			pushed.x += way.x * half;
			pushed.y += way.y * half;
		}
		for (const member of company) {
			const way = away(member, dog, turn(dog, index));
			if (way.length >= spacing) continue;
			push.x += way.x * (spacing - way.length);
			push.y += way.y * (spacing - way.length);
		}
	});
	const most = shove * dt;
	dogs.forEach((dog, index) => {
		const push = pushes[index] as MapPoint;
		const length = Math.hypot(push.x, push.y);
		if (!length) return;
		const scale = Math.min(1, most / length);
		const x = dog.x + push.x * scale;
		const y = dog.y + push.y * scale;
		if (!walkable(x, y)) return;
		dog.x = x;
		dog.y = y;
	});
}
