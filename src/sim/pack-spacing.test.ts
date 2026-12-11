import { expect, test } from "vitest";
import { type Dog, ditchdogs } from "./pack";
import { separate } from "./pack-spacing";

test("a push onto ground that cannot be walked slides along it, or is dropped, and the fleeing are left alone", () => {
	const [a, b, c] = ditchdogs({ x: 0, y: 0 }, 3) as [Dog, Dog, Dog];
	for (const dog of [a, b, c]) Object.assign(dog, { x: 0, y: 0 });
	c.state = "flee";
	separate([a, b, c], [], 1, (x) => x <= 0);
	// The dog pushed toward positive x slides along the edge instead; the other moves away; the fleeing one is not touched.
	const [edge, free] = a.x > b.x ? [a, b] : [b, a];
	expect(edge.x).toBe(0);
	expect(edge.y).not.toBe(0);
	expect(free.x).toBeLessThan(0);
	expect(c).toMatchObject({ x: 0, y: 0 });
	// Walled in on every side, it stays where it is.
	const [d, e] = ditchdogs({ x: 0, y: 0 }, 2) as [Dog, Dog];
	for (const dog of [d, e]) Object.assign(dog, { x: 0, y: 0 });
	separate([d, e], [], 1, () => false);
	expect([d, e]).toMatchObject([
		{ x: 0, y: 0 },
		{ x: 0, y: 0 },
	]);
});
