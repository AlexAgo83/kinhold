import { expect, test } from "vitest";
import { bodyAt, onScreen, outside } from "./body-shapes";

// A camera looking along +z from the side: 100 pixels a metre, y up the screen, depth growing with z.
const project = (x: number, y: number, z: number) => ({
	x: 500 + x * 100,
	y: 500 - y * 100,
	depth: 0.5 + z / 100,
	visible: true,
});
const right = { x: 1, y: 0, z: 0 };
const man = onScreen(project, right, { x: 0, y: 0, z: 0 }, 0, "man");
// A wolf facing +x, its snout to the right of the screen.
const wolf = onScreen(
	project,
	right,
	{ x: 0, y: 0, z: 0 },
	Math.PI / 2,
	"wolf",
);

test("a man is picked by his head, his belly and his legs, and not beside him", () => {
	for (const height of [1.75, 1, 0.1])
		expect(outside({ x: 500, y: 500 - height * 100 }, man)).toBeLessThanOrEqual(
			0,
		);
	expect(outside({ x: 560, y: 400 }, man)).toBeGreaterThan(10);
	expect(outside({ x: 500, y: 300 }, man)).toBeGreaterThan(10);
});

test("a wolf is picked from its haunches to its snout, and not over its back", () => {
	for (const x of [-0.6, 0, 0.9, 1.08])
		expect(outside({ x: 500 + x * 100, y: 450 }, wolf)).toBeLessThanOrEqual(0);
	expect(outside({ x: 500, y: 500 - 140 }, wolf)).toBeGreaterThan(10);
	expect(outside({ x: 500 + 130, y: 450 }, wolf)).toBeGreaterThan(5);
});

test("where bodies overlap the nearest to the camera is picked, and a missing one never", () => {
	const behind = onScreen(project, right, { x: 0.2, y: 0, z: 3 }, 0, "man");
	const front = onScreen(project, right, { x: -0.2, y: 0, z: -3 }, 0, "man");
	expect(bodyAt({ x: 500, y: 400 }, [behind, front], 4)).toBe(1);
	expect(bodyAt({ x: 500, y: 400 }, [behind, undefined], 4)).toBe(0);
	expect(bodyAt({ x: 900, y: 400 }, [behind, front], 4)).toBe(-1);
});

test("a capsule reaching behind the camera is left out, so it never fills the screen", () => {
	const near = (x: number, y: number, z: number) => ({
		...project(x, y, z),
		visible: z > -0.5,
	});
	const close = onScreen(near, right, { x: 0, y: 0, z: 0 }, 0, "wolf");
	expect(close.parts).toHaveLength(5);
	const behind = onScreen(near, right, { x: 0, y: 0, z: 0 }, Math.PI, "wolf");
	expect(behind.parts.length).toBeLessThan(5);
	expect(behind.parts.length).toBeGreaterThan(0);
});
