import { type Body, overlap } from "./bodies";
import type { Dog } from "./pack";
import type { MapPoint } from "./point";

/**
 * Fastest a body is shoved aside, in metres a second, so a crowd parts instead of jumping: faster than any
 * hostile runs, so one running into another, or a member walking into one, never sinks in.
 */
const shove = 8;
/** Spreads bodies that share one spot around a stable turn, as sunflower seeds are laid out. */
const goldenTurn = Math.PI * (3 - Math.sqrt(5));

const standing = (dog: Dog) =>
	dog.state !== "dead" && dog.state !== "gone" && dog.state !== "flee";

/** A hostile's body: a raider is a man, any other is a wolf. */
// Only what a body is made of: a copy of the whole hostile each field step cost more than the overlaps.
const bodyOf = (dog: Dog): Body => ({
	x: dog.x,
	y: dog.y,
	heading: dog.heading,
	wolf: dog.kind !== "bandit",
});

/**
 * Keeps hostiles from standing in one another or in a member, by their real size (see `bodies`): every pair
 * whose bodies sink into each other is pushed apart, half each between hostiles (all of it on one not striking
 * against one that strikes) and all of it on the hostile
 * against a member, who never moves here (the movement simulation owns the members). Pushes are summed before
 * any is applied, so the order of the list changes nothing, and a push onto ground that cannot be walked is
 * slid along it or dropped. Fleeing, dead and gone hostiles are left alone.
 */
export function separate(
	dogs: Dog[],
	company: readonly MapPoint[],
	dt: number,
	walkable: (x: number, y: number) => boolean = () => true,
) {
	const pushes = dogs.map(() => ({ x: 0, y: 0 }));
	const turn = (dog: Dog, index: number) => (dog.seed ?? index) * goldenTurn;
	const bodies = dogs.map(bodyOf);
	dogs.forEach((dog, index) => {
		if (!standing(dog)) return;
		const push = pushes[index] as MapPoint;
		const body = bodies[index] as Body;
		for (let other = index + 1; other < dogs.length; other++) {
			if (!standing(dogs[other] as Dog)) continue;
			const way = overlap(
				body,
				bodies[other] as Body,
				turn(dog, index) + turn(dogs[other] as Dog, other),
			);
			if (!way.depth) continue;
			// One not striking yields to one that is; two alike share the push.
			const striking = dog.state === "bite";
			const against = dogs[other]?.state === "bite";
			const own = striking === against ? 0.5 : striking ? 0 : 1;
			const pushed = pushes[other] as MapPoint;
			push.x -= way.x * way.depth * own;
			push.y -= way.y * way.depth * own;
			pushed.x += way.x * way.depth * (1 - own);
			pushed.y += way.y * way.depth * (1 - own);
		}
		for (const member of company) {
			const way = overlap(
				{ ...member, heading: 0, wolf: false },
				body,
				turn(dog, index),
			);
			push.x += way.x * way.depth;
			push.y += way.y * way.depth;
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
		// Against ground it cannot take, a pushed body slides along it rather than staying pinned in what it touches.
		if (walkable(x, y)) {
			dog.x = x;
			dog.y = y;
		} else if (walkable(x, dog.y)) dog.x = x;
		else if (walkable(dog.x, y)) dog.y = y;
	});
}
