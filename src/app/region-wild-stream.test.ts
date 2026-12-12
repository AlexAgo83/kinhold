import { expect, test } from "vitest";
import type { LootContainer } from "../../content/region-loot";
import { streaming, wildStream } from "./region-wild-stream";
import { isCellLoot } from "./wild-cells";

/** A view that records the models it is asked to show and hide. */
function stub() {
	const models = new Set<string>();
	return {
		models,
		view: {
			regionStart: { x: 5000, y: 5000 },
			placeLoot: (id: string) => {
				models.add(id);
				return { x: 0, y: 0 };
			},
			removeLoot: (id: string) => {
				models.delete(id);
			},
		},
	};
}

function run(seed: number, at: { x: number; y: number }) {
	const containers: LootContainer[] = [];
	const { view, models } = stub();
	let place = at;
	const stream = wildStream(containers, {
		seed,
		view: () => view,
		leader: () => place,
		fits: () => true,
	});
	return {
		containers,
		models,
		stream,
		walkTo(next: { x: number; y: number }) {
			place = next;
			// One sweep: the stream sweeps on its first frame and then every few.
			for (let frame = 0; frame < 30; frame++) stream.frame();
		},
	};
}

test("two loads of one seed lay the same plants and chests round a far point", () => {
	const far = { x: 5000 + 1200, y: 5000 - 900 };
	const one = run(11, far);
	one.walkTo(far);
	const two = run(11, far);
	two.walkTo(far);
	expect(one.containers.length).toBeGreaterThan(5);
	expect(one.containers.map(({ id }) => id).sort()).toEqual(
		two.containers.map(({ id }) => id).sort(),
	);
	expect(one.containers.every(({ id }) => isCellLoot(id))).toBe(true);
	expect(one.containers.some(({ kind }) => kind === "bush")).toBe(true);
	expect(one.containers.some(({ kind }) => kind === "herbs")).toBe(true);
});

test("models show within the show distance and are hidden again once far, while the boxes stay", () => {
	const near = { x: 5000 + 900, y: 5000 + 900 };
	const walk = run(4, near);
	walk.walkTo(near);
	const first = walk.containers.length;
	expect(walk.models.size).toBeGreaterThan(0);
	for (const id of walk.models) {
		const box = walk.containers.find((entry) => entry.id === id);
		expect(
			Math.hypot(box!.offset.x - 900, box!.offset.y - 900),
		).toBeLessThanOrEqual(streaming.show);
	}
	walk.walkTo({ x: 5000 + 900 + streaming.drop + 600, y: 5000 + 900 });
	// The old boxes are kept, new ones laid, and none of the old models remain.
	expect(walk.containers.length).toBeGreaterThan(first);
	for (const id of walk.models) {
		const box = walk.containers.find((entry) => entry.id === id);
		expect(box!.offset.x).toBeGreaterThan(900 + 600 - 1);
	}
	// Coming back shows them again, without duplicating a box.
	const ids = walk.containers.map(({ id }) => id);
	walk.walkTo(near);
	expect(new Set(walk.containers.map(({ id }) => id)).size).toBe(
		walk.containers.length,
	);
	expect(walk.containers.length).toBeGreaterThanOrEqual(ids.length);
	expect(walk.models.size).toBeGreaterThan(0);
});
