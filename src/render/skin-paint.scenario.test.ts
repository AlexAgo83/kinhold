import { expect, test } from "vitest";
import { paintSkin } from "./skin-paint";
import { head, map, size, skin } from "./skin-paint-fixture";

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
