import { expect, test } from "vitest";
import { createBiomeLook } from "./biome-look";

const looks = createBiomeLook(7);

test("the baked square keeps the engine's own light: no tint, no extra fog, no grading", () => {
	for (const [x, y] of [
		[0, 0],
		[1030, 1030],
		[4096, 4096],
	] as const) {
		const look = looks.at(x, y);
		expect(look.share).toBe(0);
		for (const rgb of [
			look.ground,
			look.plant,
			look.rock,
			look.sun.noon,
			look.ambient.dusk,
		])
			expect(rgb).toEqual([1, 1, 1]);
		expect(look.fog.add).toBe(0);
		expect(look.fog.mul).toBe(1);
		expect(look.grade.noon.density).toBe(0);
		expect(look.grade.dusk.exposure).toBe(0);
	}
});

test("deep in a biome its own look applies", () => {
	// Well inside Lanternfell and Ochre Steps, the same points as the dressing's tests.
	const lantern = looks.at(-6000, 14000);
	const ochre = looks.at(-6000, -12000);
	expect(lantern.share).toBe(1);
	expect(lantern.ground[2]).toBeGreaterThan(lantern.ground[0]);
	expect(lantern.fog.mul).toBeGreaterThan(2.5);
	expect(lantern.grade.noon.hue).toBeGreaterThan(190);
	expect(lantern.grade.noon.hue).toBeLessThan(240);
	expect(ochre.ground[0]).toBeGreaterThan(ochre.ground[1]);
	expect(ochre.sun.dusk[2]).toBeLessThan(0.7);
	// Ochre's dusk grade stays the strongest warm one after the M-2002 retune (22, Lanternfell 26 is cool).
	expect(ochre.grade.dusk.density).toBeGreaterThan(15);
	expect(ochre.grade.dusk.hue).toBeLessThan(40);
});

test("the look moves a little at a time across the apron and across a biome border", () => {
	for (const [from, to] of [
		[
			[4096, 1000],
			[4096 + 900, 1000],
		],
		[
			// The stretch where the look turns from its southern biome to Lanternfell (y 5440 to 7660 on seed 7),
			// so the test reads 250 points every 20 m instead of 800 that do not change.
			[-6000, 4000],
			[-6000, 9000],
		],
	] as const) {
		let last = looks.at(from[0], from[1]);
		let worst = 0;
		// One read every 20 m, as the camera crosses the ground.
		const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 20);
		for (let step = 1; step <= steps; step++) {
			const t = step / steps;
			const look = looks.at(
				from[0] + (to[0] - from[0]) * t,
				from[1] + (to[1] - from[1]) * t,
			);
			worst = Math.max(
				worst,
				...look.ground.map((value, c) =>
					Math.abs(value - (last.ground[c] as number)),
				),
				Math.abs(look.fog.mul - last.fog.mul) / 3,
			);
			last = look;
		}
		expect(worst).toBeLessThan(0.05);
	}
});

test("the look is the same for the same seed and fast enough to read every frame", () => {
	expect(createBiomeLook(7).at(5800, 3000)).toEqual(looks.at(5800, 3000));
	const start = performance.now();
	for (let i = 0; i < 200; i++) looks.at(-9000 + i * 97, 12000 - i * 53);
	// The camera reads the look at most once a frame: one read takes a small fraction of a millisecond (about
	// 0.03 ms on a workstation), so a 1 ms bound stays far below the frame and holds on a loaded machine.
	expect((performance.now() - start) / 200).toBeLessThan(1);
});
