import { expect, test } from "vitest";
import { orderPathData, projectOrderPaths } from "./order-paths";

test("projects the selected members' own queues beneath the lead's route", () => {
	const member = (start: number, ...goals: number[]) => ({
		position: () => ({ x: start, y: 1 }),
		orders: { goals: goals.map((x) => ({ point: { x, y: 2 } })) },
	});
	const lead = member(0, 4, 8);
	const companion = member(2, 6);
	const paths = projectOrderPaths(
		[companion, member(3, 5), lead, member(1)],
		lead,
		[2, 0, 3],
		() => 5,
		({ x, y, z }) => ({ x, y: z, depth: y, visible: true }),
	);
	expect(
		paths.map(({ primary, points }) => ({
			primary,
			data: orderPathData(points),
		})),
	).toEqual([
		{ primary: false, data: "M2 1L6 2" },
		{ primary: true, data: "M0 1L4 2L8 2" },
	]);
});

test("skips invisible segments and reconnects only adjacent visible points", () => {
	const points = [true, true, false, true, true, true].map((visible, x) => ({
		x,
		y: 2,
		visible,
	}));
	expect(orderPathData(points)).toBe("M0 2L1 2M3 2L4 2L5 2");
	expect(orderPathData(points.slice(2, 4))).toBe("");
});
