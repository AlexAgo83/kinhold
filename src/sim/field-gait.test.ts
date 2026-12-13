import { expect, test } from "vitest";
import { fieldOrders, gaitPace, swimPace } from "./field-orders";
import { swims } from "./swim";

// One real second at game speed 1 covers the pace in map units.
function travelled(gait: "sneak" | "walk" | "run", seconds: number) {
	const orders = fieldOrders();
	orders.setGait(gait);
	orders.add({ x: 100, y: 0 }, "move", false);
	return orders.advance(
		seconds * 1000,
		{ x: 0, y: 0 },
		() => true,
		() => {},
	).point.x;
}

test("a sneak is half a walk and a run is faster than a walk, deterministically", () => {
	expect(gaitPace.sneak).toBe(gaitPace.walk / 2);
	const sneak = travelled("sneak", 4);
	const walk = travelled("walk", 4);
	const run = travelled("run", 4);
	expect(sneak * 2).toBeCloseTo(walk);
	expect(run).toBeGreaterThan(walk);
	expect(travelled("sneak", 4)).toBe(sneak);
});

test("the character walks by default and a gait change applies mid-walk", () => {
	const orders = fieldOrders();
	expect(orders.gait).toBe("walk");
	orders.add({ x: 100, y: 0 }, "move", false);
	const first = orders.advance(
		2000,
		{ x: 0, y: 0 },
		() => true,
		() => {},
	);
	orders.setGait("sneak");
	const second = orders.advance(
		2000,
		first.point,
		() => true,
		() => {},
	);
	expect(second.point.x - first.point.x).toBeCloseTo(first.point.x / 2);
	expect(orders.goals).toHaveLength(1);
});

test("training counts the run only when the leg ends at a run", () => {
	const gaits: string[] = [];
	const orders = fieldOrders(
		() => 1,
		(_order, _distance, _point, gait) => gaits.push(gait),
	);
	orders.setGait("run");
	orders.add({ x: 2, y: 0 }, "move", false);
	orders.advance(
		2000,
		{ x: 0, y: 0 },
		() => true,
		() => {},
	);
	expect(gaits).toEqual(["run"]);
});

test("deep water is swum at the swimming pace whatever the gait, shallow water is walked", () => {
	expect(swims(0.6)).toBe(false);
	expect(swims(1.6)).toBe(true);
	const across = (gait: "sneak" | "walk" | "run", depth: number) => {
		const orders = fieldOrders();
		orders.setGait(gait);
		orders.add({ x: 100, y: 0 }, "move", false);
		return orders.advance(
			2000,
			{ x: 0, y: 0 },
			() => true,
			() => {},
			() => depth,
		).point.x;
	};
	const walk = travelled("walk", 2);
	expect(across("walk", 0.6)).toBeCloseTo(walk);
	expect(across("run", 2)).toBeCloseTo((walk * swimPace) / gaitPace.walk);
	expect(across("sneak", 2)).toBeCloseTo((walk * swimPace) / gaitPace.walk);
});

test("a member standing in deep water swims, moving or treading water, and stops swimming once ashore", () => {
	const orders = fieldOrders();
	const step = (depth: number) =>
		orders.advance(
			100,
			{ x: 0, y: 0 },
			() => true,
			() => {},
			() => depth,
		);
	step(2);
	expect(orders.swimming).toBe(true);
	step(0.6);
	expect(orders.swimming).toBe(false);
});
