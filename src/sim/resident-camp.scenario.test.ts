import { describe, expect, it } from "vitest";
import { createCamp, stepCamp } from "./resident-camp";
import type { Plant, ResidentWorld } from "./resident-model";

const fire = { x: 100, y: 100 };

/** Two ripe bushes near the fire, picked clean once, and nothing to fear. */
function bushes() {
	const left = new Set(["east", "west"]);
	const plants: Plant[] = [
		{ id: "east", kind: "berries", at: { x: 112, y: 100 } },
		{ id: "west", kind: "berries", at: { x: 88, y: 104 } },
	];
	const picked: string[] = [];
	const world: ResidentWorld = {
		ripe: () => plants.filter(({ id }) => left.has(id)),
		pick(id) {
			if (!left.delete(id)) return 0;
			picked.push(id);
			return 3;
		},
		threats: () => [],
	};
	return { world, picked };
}

describe("a camp over days", () => {
	it("lights one fire for the whole camp, and every resident is warmed by it", () => {
		const camp = createCamp(4101, fire, 17, 3);
		stepCamp(camp, 19.5);
		const fires = camp.residents.map((r) => r.fire?.litAt);
		expect(fires.every((litAt) => litAt !== undefined)).toBe(true);
		expect(new Set(fires).size).toBe(1);
		expect(camp.residents.every((r) => r.warmth > 40)).toBe(true);
	});

	it("never sends two residents to the same bush at once", () => {
		const camp = createCamp(4101, fire, 6.6, 3);
		for (const r of camp.residents) {
			r.pack.berries = 0;
			r.pack.rations = 0;
			r.profile.needs.hunger = 50;
		}
		const { world, picked } = bushes();
		let overlap = 0;
		for (let hour = 6.6; hour < 12; hour += 0.02) {
			stepCamp(camp, hour, world);
			const going = camp.residents
				.filter((r) => !r.dead && r.task?.kind === "forage")
				.map((r) => r.task?.plant?.id);
			if (new Set(going).size !== going.length) overlap++;
		}
		expect(overlap).toBe(0);
		expect(picked.sort()).toEqual(["east", "west"]);
	});

	it("goes through four days with every resident living by its own needs", () => {
		const camp = createCamp(4101, fire, 6, 5);
		stepCamp(camp, 6 + 96, undefined, true);
		for (const r of camp.residents) {
			expect(Number.isFinite(r.warmth)).toBe(true);
			expect(r.clock).toBeCloseTo(102, 5);
		}
		expect(
			new Set(camp.residents.map((r) => `${r.bedAt.x},${r.bedAt.y}`)).size,
		).toBe(5);
	});
});
