import { seededRandom } from "./random";

// The minimal weather: rain or dry, the same for a given day and hour (see docs/design/survival/camp.md).
/** The share of days that bring a spell of rain. */
const rainyDays = 0.35;
/** A spell starts between these hours and lasts this many hours. */
const earliest = 4;
const latest = 18;
const shortest = 2;
const longest = 6;

/** The hours of the day's rain spell, or none on a dry day: drawn from the day alone, so a reload sees the same. */
function spell(day: number) {
	const draw = seededRandom(day * 7919 + 17);
	if (draw() >= rainyDays) return undefined;
	const start = earliest + Math.floor(draw() * (latest - earliest + 1));
	return {
		start,
		end: start + shortest + Math.floor(draw() * (longest - shortest + 1)),
	};
}

/** Whether it rains at `hours` on the game clock (hours since the first midnight). */
export function raining(hours: number) {
	const day = Math.floor(hours / 24);
	const hour = hours - day * 24;
	const today = spell(day);
	const yesterday = spell(day - 1);
	return (
		(today !== undefined && hour >= today.start && hour < today.end) ||
		(yesterday !== undefined && hour + 24 < yesterday.end)
	);
}
