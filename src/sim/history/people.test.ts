import { beforeAll, describe, expect, it } from "vitest";
import { waterways } from "../world/polylines";
import { type ResourceFields, resourceFields } from "../world/resource-fields";
import {
	ageOf,
	alive,
	biography,
	chooseSite,
	longestLived,
	runCamp,
} from "./people";

const near = 128 * 256 + 80;
const area = { column: 70, row: 118, size: 21 };
let fields: ResourceFields;
let cell = 0;
beforeAll(() => {
	waterways(11);
	fields = resourceFields(11, area);
	cell = chooseSite(fields, near, 8);
});

describe("people of a camp history", () => {
	it("is deterministic for a seed and differs between seeds", () => {
		const a = runCamp(11, fields, cell, 40);
		const b = runCamp(11, fields, cell, 40);
		expect(Array.from(b.series)).toEqual(Array.from(a.series));
		expect(b.count).toBe(a.count);
		const c = runCamp(12, fields, cell, 40);
		expect(Array.from(c.series)).not.toEqual(Array.from(a.series));
	});

	it("has births, deaths and a bounded population", () => {
		const h = runCamp(11, fields, cell, 60);
		expect(h.count).toBeGreaterThan(6);
		expect(Math.max(...h.series)).toBeLessThan(500);
		let dead = 0;
		for (let i = 0; i < h.count; i++) if (!alive(h, i)) dead++;
		expect(dead).toBeGreaterThan(0);
		let living = 0;
		for (let i = 0; i < h.count; i++) if (alive(h, i)) living++;
		expect(h.series[h.series.length - 1]).toBe(living);
	});

	it("keeps a readable biography per person, in order", () => {
		const h = runCamp(11, fields, cell, 60);
		const [first] = longestLived(h, 1);
		const lines = biography(h, first as number);
		expect(lines[0]?.kind).toBe("born");
		for (let i = 1; i < lines.length; i++)
			expect(lines[i]?.step).toBeGreaterThanOrEqual(
				lines[i - 1]?.step as number,
			);
		for (let i = 0; i < h.count; i++)
			if (!alive(h, i)) {
				const last = biography(h, i).at(-1);
				expect(last?.kind).toBe("died");
				expect(ageOf(h, i, h.death[i] as number)).toBeLessThan(110);
			}
	});

	it("gives children no work and the old their rest", () => {
		const h = runCamp(11, fields, cell, 60);
		for (let i = 0; i < h.count; i++) {
			if (!alive(h, i)) continue;
			const age = ageOf(h, i);
			if (age < 14) expect(h.role[i]).toBe(0);
			if (age >= 60) expect(h.role[i]).toBe(4);
		}
	});
});
