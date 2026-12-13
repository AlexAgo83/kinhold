import { expect, test } from "vitest";
import { checksum } from "./checksum";
import { generateTile } from "./tile-field";

// Coarse copies keep the scenarios small: the samples are those of the full tile at the same positions.
const COARSE = 16;

test("the Thistlewake profile is on by default since the generated start (M-2005): a tile is the same without the option and with it", () => {
	const plain = generateTile(7, 1, 1, COARSE);
	const on = generateTile(7, 1, 1, COARSE, { thistleProfile: true });
	const off = generateTile(7, 1, 1, COARSE, { thistleProfile: false });
	expect(checksum(on.heights)).toBe(checksum(plain.heights));
	expect(checksum(on.pixels)).toBe(checksum(plain.pixels));
	expect(checksum(off.heights)).not.toBe(checksum(plain.heights));
});

test("with the profile on, a Thistlewake tile gains relief and stays deterministic", () => {
	const range = (heights: Uint16Array) =>
		Math.max(...heights) - Math.min(...heights);
	const plain = generateTile(7, 1, 1, COARSE, { thistleProfile: false });
	const hilly = generateTile(7, 1, 1, COARSE, { thistleProfile: true });
	const again = generateTile(7, 1, 1, COARSE, { thistleProfile: true });
	expect(checksum(hilly.heights)).toBe(checksum(again.heights));
	expect(checksum(hilly.heights)).not.toBe(checksum(plain.heights));
	expect(range(hilly.heights)).toBeGreaterThan(range(plain.heights) * 3);
});

test("with the profile on, tiles of the other biomes are byte for byte what they were", () => {
	// Two tiles of the Ochre Steps and two of the Lanternfell, away from any Thistlewake weight.
	for (const [tx, ty] of [
		[8, -10],
		[7, -11],
		[2, 13],
		[3, 12],
	] as const) {
		const plain = generateTile(7, tx, ty, COARSE, { thistleProfile: false });
		const on = generateTile(7, tx, ty, COARSE, { thistleProfile: true });
		expect(checksum(on.heights), `heights at ${tx}, ${ty}`).toBe(
			checksum(plain.heights),
		);
		expect(checksum(on.pixels), `ground at ${tx}, ${ty}`).toBe(
			checksum(plain.pixels),
		);
	}
});
