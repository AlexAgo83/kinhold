import { expect, test } from "vitest";
import { paintSkin, surfaceMap } from "./skin-paint";

// A 64-texel texture covered by one square of chest seen from the front: 0.4 m wide, 0.4 m tall.
const size = 64;
const head = { bottom: 1.55, top: 1.75, front: 0.11 };
const chest = {
	positions: [-0.2, 1.5, 0.05, 0.2, 1.5, 0.05, 0.2, 1.1, 0.05, -0.2, 1.1, 0.05],
	uvs: [0, 0, 1, 0, 1, 1, 0, 1],
	indices: [0, 1, 2, 0, 2, 3],
};
const map = surfaceMap([chest], size, size);
const skin = new Uint8Array(size * size * 4).fill(160);

test("every texel of the square lands on the chest", () => {
	expect(map.some(Number.isNaN)).toBe(false);
	// The top left texel sits near the top left corner, the bottom right one near the opposite corner.
	expect(map[0]).toBeCloseTo(-0.2, 1);
	expect(map[1]).toBeCloseTo(1.5, 1);
	const last = 3 * (size * size - 1);
	expect(map[last]).toBeCloseTo(0.2, 1);
	expect(map[last + 1]).toBeCloseTo(1.1, 1);
});

test("no layer leaves the texture as drawn, and a layer touches it the same way every time", () => {
	expect(
		paintSkin(skin, size * size, map, head, {}, [0, 0, 0], [1, 1, 1]),
	).toEqual(skin);
	const scarred = paintSkin(
		skin,
		size * size,
		map,
		head,
		{ scar: "torso" },
		[0, 0, 0],
		[1, 1, 1],
	);
	expect(scarred).not.toEqual(skin);
	expect(scarred).toEqual(
		paintSkin(
			skin,
			size * size,
			map,
			head,
			{ scar: "torso" },
			[0, 0, 0],
			[1, 1, 1],
		),
	);
	// A healed cut is a thin line, not a patch.
	let changed = 0;
	for (let i = 0; i < skin.length; i += 4)
		if (scarred[i] !== skin[i] || scarred[i + 1] !== skin[i + 1]) changed++;
	expect(changed).toBeGreaterThan(0);
	expect(changed).toBeLessThan(size * size * 0.1);
});

test("body hair takes the hair colour whatever the skin tone, and denser hair covers more", () => {
	const cover = (bodyHair: number) => {
		const painted = paintSkin(
			skin,
			size * size,
			map,
			head,
			{ bodyHair },
			[40, 30, 20],
			[0.5, 0.5, 0.5],
		);
		let dark = 0;
		for (let i = 0; i < skin.length; i += 4)
			if ((painted[i] ?? 0) < 150) dark++;
		return dark;
	};
	expect(cover(1)).toBeGreaterThan(0);
	expect(cover(3)).toBeGreaterThan(cover(1));
});
