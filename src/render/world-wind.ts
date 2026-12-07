/** One wind for the whole region: the grass bends to it, the particles ride it and the ambience sounds it. */
export type Wind = {
	/** Where it blows toward, in radians on the map (0 is +x, a quarter turn is +y). */
	direction: number;
	/** How hard it blows, from 0 (calm) to 1 (a strong gust). */
	strength: number;
};

/** A stable value in [0, 1) for an integer: the same day always gets the same weather. */
function hash(value: number) {
	let h = Math.imul(value ^ 0x5bd1e995, 0x27d4eb2d);
	h ^= h >>> 15;
	h = Math.imul(h, 0x165667b1);
	h ^= h >>> 13;
	return (h >>> 0) / 4_294_967_296;
}

/** A day's settled wind: its bearing and how windy the day is. */
function dayWind(day: number) {
	return {
		direction: hash(day * 2 + 1) * Math.PI * 2,
		base: 0.2 + hash(day * 2 + 2) * 0.4,
	};
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * The wind at a game time in hours since the first day: each day has its own bearing and breeziness, drawn
 * from the day number; across the day the bearing wanders a few degrees and gusts come and go every few
 * minutes. The change from one day to the next is eased over the first hour, so it never jumps.
 */
export function windAt(hours: number): Wind {
	const day = Math.floor(hours / 24);
	const today = dayWind(day);
	const yesterday = dayWind(day - 1);
	const ease = smooth(Math.min(1, hours - day * 24));
	const turn =
		Math.atan2(
			Math.sin(today.direction - yesterday.direction),
			Math.cos(today.direction - yesterday.direction),
		) * ease;
	const base = yesterday.base + (today.base - yesterday.base) * ease;
	// Game minutes: gusts are three waves of a few minutes that sometimes line up.
	const minutes = hours * 60;
	const gust =
		Math.max(0, Math.sin(minutes / 3.1)) *
		Math.max(0, Math.sin(minutes / 7.3 + 1)) *
		(0.6 + 0.4 * Math.sin(minutes / 13.7));
	return {
		direction: yesterday.direction + turn + 0.2 * Math.sin(hours / 2.3),
		strength: Math.min(1, base + gust * 0.5),
	};
}

/** Metres a gust front travels in a game minute, and the length of the wave across the grass. */
export const gustSpeed = 9;
export const gustLength = 26;

/**
 * How much of a gust passes over a ground point at a time, from 0 to 1: a band of lighter grass that crosses
 * the meadows along the wind. The render evaluates the same wave in the grass shader.
 */
export function gustAt(x: number, y: number, minutes: number, wind: Wind) {
	const along = x * Math.cos(wind.direction) + y * Math.sin(wind.direction);
	const phase = ((along - minutes * gustSpeed) / gustLength) * Math.PI * 2;
	return Math.max(0, Math.sin(phase)) ** 4 * wind.strength;
}
