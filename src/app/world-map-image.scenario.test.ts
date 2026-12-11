import { describe, expect, it } from "vitest";
import { createExplored, markExplored } from "../sim/world-explored";
import { computeField, type Slicing } from "./world-field";
import {
	mapSide,
	parchment,
	toMapPixel,
	worldMapImage,
} from "./world-map-image";

const inert: Slicing = {
	stop: () => false,
	progress: () => {},
	now: () => performance.now(),
	pause: async () => {},
	budget: Number.POSITIVE_INFINITY,
};

/** Half the size of the cached picture and a quarter of its field: the same code, a budget a CI runner can keep. */
const side = mapSide / 2;
const maps = new Map<number, ReturnType<typeof worldMapImage>>();

/** The map of a seed from its real field (256 m cells here, 128 m in the game), built once per seed. */
async function mapOf(seed: number) {
	const known = maps.get(seed);
	if (known) return known;
	const field = await computeField(seed, 8, inert);
	if (!field) throw new Error("the field was stopped");
	const map = worldMapImage(field, seed, side);
	maps.set(seed, map);
	return map;
}

const pixel = (pixels: Uint8ClampedArray, x: number, y: number) => {
	const { px, py } = toMapPixel(x, y, side);
	const offset = (Math.floor(py) * side + Math.floor(px)) * 4;
	return [
		pixels[offset] ?? 0,
		pixels[offset + 1] ?? 0,
		pixels[offset + 2] ?? 0,
	];
};

describe("the whole-Broad map of a seed", () => {
	it("is blank parchment until the company has walked, then shows only what it walked", async () => {
		const map = await mapOf(11);
		const explored = createExplored();
		const blank = map.compose(explored);
		expect(pixel(blank, 3000, -2200)).toEqual([...parchment]);
		expect(pixel(blank, 18000, 8000)).toEqual([...parchment]);
		for (const [x, y] of [
			[2560, -2560],
			[3584, -2560],
			[2560, -1536],
			[3584, -1536],
		])
			markExplored(explored, x as number, y as number, 0);
		const walked = map.compose(explored);
		expect(pixel(walked, 3000, -2200)).not.toEqual([...parchment]);
		expect(pixel(walked, 18000, 8000)).toEqual([...parchment]);
		expect(pixel(walked, -8000, 12000)).toEqual([...parchment]);
	});

	it("moves the rivers, the roads and the relief with the seed", async () => {
		const first = await mapOf(11);
		const other = await mapOf(1);
		let differing = 0;
		for (let at = 0; at < first.terrain.length; at += 4)
			if (
				Math.abs((first.terrain[at] ?? 0) - (other.terrain[at] ?? 0)) +
					Math.abs(
						(first.terrain[at + 1] ?? 0) - (other.terrain[at + 1] ?? 0),
					) >
				12
			)
				differing++;
		expect(differing).toBeGreaterThan(500);
	});

	it("rebuilds the picture only when the walked area has grown", async () => {
		const map = await mapOf(11);
		const explored = createExplored();
		const first = map.compose(explored);
		expect(map.compose(explored)).toBe(first);
		const before = first.slice();
		markExplored(explored, 2560, -2560);
		const after = map.compose(explored);
		expect(after).toBe(first);
		expect(after).not.toEqual(before);
	});

	it("paints the rivers and the roads of the seed and a relief with light and shade", async () => {
		const { terrain } = await mapOf(11);
		let water = 0;
		let dark = 0;
		let light = 0;
		for (let at = 0; at < terrain.length; at += 4) {
			const [red, green, blue] = [
				terrain[at] ?? 0,
				terrain[at + 1] ?? 0,
				terrain[at + 2] ?? 0,
			];
			if (blue > red + 70 && blue > green) water++;
			const sum = red + green + blue;
			if (sum < 330) dark++;
			if (sum > 560) light++;
		}
		expect(water).toBeGreaterThan(200);
		expect(dark).toBeGreaterThan(5000);
		expect(light).toBeGreaterThan(5000);
	});
});
