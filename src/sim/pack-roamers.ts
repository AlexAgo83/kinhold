import { deerHerd } from "./deer";
import { bandits, type Dog, ditchdogs } from "./pack";
import type { MapPoint } from "./point";
import { seededRandom } from "./random";

/** The world is cut into squares this many metres wide; each may hold one wandering band a day. */
export const roamCell = 60;
/** A band appears this far from the nearest member, out of sight, and no further. */
const spawnNear = 45;
const spawnFar = 90;
/** A wanderer that drifts this far from every member leaves the world. */
const leave = 120;
/** Wanderers alive at once, at most. */
const crowd = 9;
/** The share of squares that hold a band on a given day. */
const bandChance = 0.18;
/** The share of the other squares that hold a herd of deer. */
const herdChance = 0.14;

const gap = (a: MapPoint, b: MapPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const living = (dog: Dog) => dog.state !== "dead" && dog.state !== "gone";

/** The number one square draws its band from: the same world seed, day and square always give the same one. */
const cellSeed = (seed: number, day: number, cx: number, cy: number) =>
	(seed ^
		Math.imul(cx, 73_856_093) ^
		Math.imul(cy, 19_349_663) ^
		Math.imul(day + 1, 83_492_791)) >>>
	0;

/**
 * The band a square holds on a day, if any: two or three wolves or raiders somewhere inside it, or, in a square
 * without them, a herd of one to four deer.
 * shortcut: deer graze on any walkable ground; keep them to meadows and wood edges once the sim knows the cover.
 */
export function cellBand(
	seed: number,
	day: number,
	cx: number,
	cy: number,
): Dog[] | undefined {
	const band = cellSeed(seed, day, cx, cy);
	const draw = seededRandom(band);
	if (draw() >= bandChance) return cellHerd(band, cx, cy);
	const wolves = draw() < 0.55;
	const count = 2 + Math.floor(draw() * 2);
	const at = {
		x: (cx + 0.2 + draw() * 0.6) * roamCell,
		y: (cy + 0.2 + draw() * 0.6) * roamCell,
	};
	const dogs = wolves ? ditchdogs(at, count) : bandits(at, day, count);
	return dogs.map((dog, index) => ({
		...dog,
		state: "roam",
		band,
		...(wolves ? {} : { seed: 9000 + ((band + index) % 1_000_000) }),
	}));
}

/** A herd of deer from its own draw, so adding them left every square's band as it was. */
function cellHerd(band: number, cx: number, cy: number): Dog[] | undefined {
	const draw = seededRandom(band ^ 0x5eed_dee7);
	if (draw() >= herdChance) return undefined;
	const count = 1 + Math.floor(draw() * 4);
	const at = {
		x: (cx + 0.2 + draw() * 0.6) * roamCell,
		y: (cy + 0.2 + draw() * 0.6) * roamCell,
	};
	return deerHerd(at, count, band);
}

/**
 * Brings in the bands of the squares around the company that have not had their turn today (`done` holds
 * them, as "x,y"): a band comes only on walkable ground, out of sight and while the world is not crowded.
 * New hostiles take the places of gone ones, so the places of the dead (their bodies) hold.
 */
export function spawnRoamers(
	dogs: Dog[],
	company: readonly MapPoint[],
	seed: number,
	day: number,
	done: Set<string>,
	walkable: (x: number, y: number) => boolean = () => true,
) {
	if (!company.length) return;
	const nearest = (point: MapPoint) =>
		Math.min(...company.map((member) => gap(member, point)));
	const span = (value: number) => [
		Math.floor((value - spawnFar) / roamCell),
		Math.floor((value + spawnFar) / roamCell),
	];
	for (const member of company) {
		const [x0 = 0, x1 = 0] = span(member.x);
		const [y0 = 0, y1 = 0] = span(member.y);
		for (let cx = x0; cx <= x1; cx++)
			for (let cy = y0; cy <= y1; cy++) {
				const key = `${cx},${cy}`;
				if (done.has(key)) continue;
				const band = cellBand(seed, day, cx, cy);
				const lead = band?.[0];
				if (!band || !lead) {
					done.add(key);
					continue;
				}
				const far = nearest(lead);
				// Too close: it comes once the company has moved off. Too far: another day's walk may bring it.
				if (far < spawnNear || far > spawnFar) continue;
				if (
					dogs.filter((dog) => dog.band !== undefined && living(dog)).length +
						band.length >
					crowd
				)
					return;
				done.add(key);
				if (!band.every((dog) => walkable(dog.x, dog.y))) continue;
				for (const dog of band) {
					const free = dogs.findIndex(({ state }) => state === "gone");
					if (free < 0) dogs.push(dog);
					else dogs[free] = dog;
				}
			}
	}
}

/** Wanderers out of every member's way that have drifted far off are gone. */
export function retireRoamers(
	dogs: Dog[],
	company: readonly MapPoint[],
	keep?: (dog: Dog) => boolean,
) {
	for (const dog of dogs)
		if (
			dog.band !== undefined &&
			(dog.state === "roam" ||
				dog.state === "lurk" ||
				dog.state === "graze" ||
				dog.state === "alert") &&
			company.every((member) => gap(member, dog) > leave) &&
			!keep?.(dog)
		)
			dog.state = "gone";
}
