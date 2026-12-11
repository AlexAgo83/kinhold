import { expect, test } from "vitest";
import { startFord } from "./start-river";
import { generateTile } from "./tile-field";

test("with the start profile a tile at the ford has a river bed", () => {
	const seed = 7;
	const ford = startFord(seed);
	const tx = Math.floor(ford.x / 1024);
	const ty = Math.floor(ford.y / 1024);
	const spacing = 8;
	const grid = 1024 / spacing + 1;
	const plain = generateTile(seed, tx, ty, spacing);
	const profiled = generateTile(seed, tx, ty, spacing, { startProfile: true });
	const bed = (pixels: Uint8Array) => {
		let count = 0;
		for (let index = 0; index < grid * grid; index++)
			if ((pixels[index * 4 + 2] as number) > 200) count++;
		return count;
	};
	// The square is baked by default, so the tile has no river of its own without the profile.
	expect(bed(plain.pixels)).toBe(0);
	expect(bed(profiled.pixels)).toBeGreaterThan(20);
});
