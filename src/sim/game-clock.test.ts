import { expect, test } from "vitest";
import { fieldOrders, type GameSpeed } from "./field-orders";
import {
	gameClock,
	HOURS_PER_DAY,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "./game-clock";

test("the selected speed scales field travel and pause preserves the clock", () => {
	for (const speed of [1, 2, 3] as const satisfies readonly GameSpeed[]) {
		const clock = gameClock(0);
		const orders = fieldOrders();
		orders.add({ x: 30, y: 0 }, "move", false);
		clock.setSpeed(speed, 1500);
		const elapsed = clock.sample(4500);
		const moved = orders.advance(
			elapsed - 500,
			{ x: 0, y: 0 },
			() => true,
			() => {},
		);
		// Three real seconds of walking at 1.4 m/s, scaled by the game speed.
		expect(moved.point.x).toBeCloseTo(1.4 * 3 * speed);
		clock.setSpeed(0, 4500);
		expect(clock.sample(6000)).toBe(elapsed);
		clock.setSpeed(speed, 6000);
		expect(clock.sample(7500)).toBe(elapsed + 500 * speed);
	}
});

test("a game hour takes 60 real seconds and a game day takes 24 real minutes at speed 1", () => {
	const clock = gameClock(0);
	expect(clock.sample(60_000)).toBe(SIMULATION_MILLISECONDS_PER_HOUR);
	expect(clock.sample(24 * 60_000)).toBe(
		HOURS_PER_DAY * SIMULATION_MILLISECONDS_PER_HOUR,
	);
});

test("carrying time across a waypoint preserves the next order and stops at obstacles", () => {
	const orders = fieldOrders();
	const events: string[] = [];
	// Travel covers three times the distance per simulation millisecond since the clock slowed.
	orders.add({ x: 2.1, y: 0 }, "move", true);
	orders.add({ x: 4.2, y: 0 }, "gather", true);
	const onReach = (event: string) => events.push(event);
	const first = orders.advance(700, { x: 0, y: 0 }, () => true, onReach);
	expect(first.point.x).toBeCloseTo(2.94);
	expect(events).toEqual(["reached"]);
	expect(orders.task).toBe("gather");
	const blocked = orders.advance(400, first.point, (x) => x < 3.12, onReach);
	expect(blocked.point).toEqual(first.point);
	const last = orders.advance(400, blocked.point, () => true, onReach);
	expect(last.point.x).toBe(4.2);
	expect(events).toEqual(["reached", "wood"]);
	expect(orders.member.wood).toBe(1);
	expect(orders.goals).toHaveLength(0);
});
