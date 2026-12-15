import { describe, expect, it } from "vitest";
import { islandLand } from "../world/island";
import { fieldSide } from "../world/resource-fields";
import { startSite } from "../world/start-site";
import { pointOf } from "./live";

/**
 * The land the player can walk to from the start: the island is one piece of land, so every settlement the history
 * puts on land is reachable on foot (rivers and lakes are swum, see swim.ts). Measured over seeds 11 to 15 with the
 * whole history (docs/design/world-history.md, "Reaching the far camps"): 300 of 300 standing camps on dry land of
 * the start's land mass.
 */
const landOf = (seed: number) => {
	const land = new Uint8Array(fieldSide * fieldSide);
	for (let cell = 0; cell < land.length; cell++) {
		const at = pointOf(cell);
		land[cell] = islandLand(seed, at.x, at.y) > 0.5 ? 1 : 0;
	}
	return land;
};

function reached(land: Uint8Array, origin: number) {
	const seen = new Uint8Array(land.length);
	const queue = [origin];
	seen[origin] = 1;
	for (let i = 0; i < queue.length; i++) {
		const cell = queue[i] as number;
		const x = cell % fieldSide;
		const y = (cell / fieldSide) | 0;
		for (const [dx, dy] of [
			[1, 0],
			[-1, 0],
			[0, 1],
			[0, -1],
		] as const) {
			const nx = x + dx;
			const ny = y + dy;
			if (nx < 0 || ny < 0 || nx >= fieldSide || ny >= fieldSide) continue;
			const next = ny * fieldSide + nx;
			if (seen[next] || !land[next]) continue;
			seen[next] = 1;
			queue.push(next);
		}
	}
	return queue.length;
}

describe("the land of the island", () => {
	it("is one piece the start belongs to", () => {
		for (const seed of [11, 12]) {
			const land = landOf(seed);
			const start = startSite(seed);
			const origin =
				Math.floor((start.y - pointOf(0).y) / 128 + 0.5) * fieldSide +
				Math.floor((start.x - pointOf(0).x) / 128 + 0.5);
			expect(land[origin]).toBe(1);
			const total = land.reduce((sum, one) => sum + one, 0);
			expect(reached(land, origin) / total).toBeGreaterThan(0.99);
		}
	});
});
