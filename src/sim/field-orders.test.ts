import { expect, test } from "vitest";
import { fieldOrders, riseTime } from "./field-orders";

test("orders come back as a save kept them, and nonsense in a save is ignored", () => {
	const orders = fieldOrders();
	orders.setGait("run");
	orders.add({ x: 5, y: 6 }, "move", false);
	orders.add({ x: 7, y: 8 }, "gather", true);
	const saved = orders.snapshot();
	const again = fieldOrders();
	again.restore(saved);
	expect(again.snapshot()).toEqual(saved);
	const wrong = fieldOrders();
	wrong.restore({
		gait: "fly" as never,
		task: "levitate",
		goals: [{ point: { x: Number.NaN, y: 1 }, order: "move" }],
	});
	expect(wrong.snapshot()).toEqual({
		gait: "walk",
		task: "idle",
		goals: [],
		wood: 0,
	});
});

test("a move steered every frame keeps walking", () => {
	const orders = fieldOrders();
	let at = { x: 0, y: 0 };
	for (let frame = 0; frame < 30; frame++) {
		orders.add({ x: 10, y: frame * 0.1 }, "move", false);
		at = orders.advance(
			16,
			at,
			() => true,
			() => {},
		).point;
	}
	// 480 ms at the walking pace, less the part of a tick still pending.
	expect(at.x).toBeGreaterThan(1.5);
	expect(orders.snapshot().goals).toHaveLength(1);
});

test("a member sits or lies to rest, and an order gets them up before they set off", () => {
	const orders = fieldOrders();
	const step = (ms: number, at = { x: 0, y: 0 }) =>
		orders.advance(
			ms,
			at,
			() => true,
			() => {},
		).point;
	orders.rest();
	expect([orders.restPose, orders.grounded]).toEqual(["sit", false]);
	// From standing the body gets down first; the clock runs at sleep speed only once it is on the ground.
	expect(orders.settling).toBe("sit");
	step(riseTime.sit);
	expect(orders.settling).toBeUndefined();
	orders.lie();
	expect(orders.settling).toBeUndefined();
	expect([orders.restPose, orders.grounded]).toEqual(["lie", true]);
	expect(orders.rising).toBeUndefined();
	// A lying member is saved lying and comes back lying.
	const again = fieldOrders();
	again.restore(orders.snapshot());
	expect(again.restPose).toBe("lie");
	orders.add({ x: 10, y: 0 }, "move", false);
	expect([orders.restPose, orders.rising, orders.grounded]).toEqual([
		undefined,
		"lie",
		true,
	]);
	// Still getting up: no step taken until they stand.
	expect(step(riseTime.lie - 50)).toEqual({ x: 0, y: 0 });
	step(50);
	expect([orders.rising, orders.grounded]).toEqual([undefined, false]);
	expect(step(500).x).toBeGreaterThan(0);
	// Getting up from sitting is quicker, and waking a standing member does nothing.
	orders.rest();
	orders.wake();
	expect(orders.rising).toBe("sit");
	step(riseTime.sit);
	orders.wake();
	expect(orders.rising).toBeUndefined();
});
