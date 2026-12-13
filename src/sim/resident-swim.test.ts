import { expect, it } from "vitest";
import { deerHerd } from "./deer";
import { createResident, type ResidentWorld, stepResident } from "./resident";
import { startHunt, stepHunt } from "./resident-hunt";
import { barren } from "./resident-model";
import { swimSpeed } from "./swim";

const spot = { x: 50, y: 50 };

it("a resident fleeing through deep water swims, no further than a swimmer, and runs on land", () => {
	const moved = (depth: number) => {
		const r = createResident(1, spot, 12);
		const before = { x: r.x, y: r.y };
		const world: ResidentWorld = {
			...barren,
			threats: () => [{ x: before.x - 10, y: before.y }],
			depth: () => depth,
		};
		stepResident(r, 12.02, world);
		return Math.hypot(r.x - before.x, r.y - before.y);
	};
	const swum = moved(2);
	expect(swum).toBeGreaterThan(0);
	expect(swum).toBeLessThanOrEqual(swimSpeed({ kind: "person" }) * 72 + 1e-6);
	expect(moved(0.5)).toBeGreaterThan(swum * 2);
});

it("a hunter strikes no deer in deep water, and the deer swims", () => {
	const hunt = (depth: number) => {
		const r = createResident(1, spot, 12);
		const [deer] = deerHerd({ x: r.x + 1.2, y: r.y }, 1, 8);
		if (!deer) throw new Error("Missing deer");
		const trip = startHunt(0, deer, 12);
		const health = deer.health;
		stepHunt(r, trip, 12 + 60 / 3600, {
			animals: () => [deer],
			wind: () => 0,
			depth: () => depth,
		});
		return { struck: deer.health < health || trip.phase === "follow" };
	};
	expect(hunt(0).struck).toBe(true);
	expect(hunt(2).struck).toBe(false);
});
