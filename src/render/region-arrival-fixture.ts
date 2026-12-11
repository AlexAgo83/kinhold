import type { ArrivalTerrain } from "./region-arrival";

/** A valley: a river along x = 0 with its water at 0, the ground rising gently on both sides. */
export const valley = (
	overrides: Partial<ArrivalTerrain> = {},
): ArrivalTerrain => ({
	height: (x) => 0.06 * Math.abs(x),
	river: (x) => Math.abs(x),
	water: () => 0,
	inside: (x, y) => Math.abs(x) < 400 && Math.abs(y) < 400,
	...overrides,
});
// On the flow line itself, as a ford start is: neither bank is nearer.
export const start = { x: 0, y: 0 };
export const seeds = Array.from({ length: 16 }, (_, i) => 1 + i * 7919);
