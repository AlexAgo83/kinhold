import { expect, test } from "vitest";
import { fieldOrders } from "./field-orders";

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
