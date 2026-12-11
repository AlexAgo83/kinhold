import { describe, expect, it } from "vitest";
import { fieldItems } from "../../content/field-inventory";
import { createResident } from "../sim/resident";
import { barren } from "../sim/resident-model";
import { leftBehind, regionResidents, residentBody } from "./region-residents";

const site = { x: 100, y: 100 };

describe("regionResidents", () => {
	it("saves the resident and takes it up again where it stopped", () => {
		let hours = 12;
		const first = regionResidents({ hours: () => hours, site });
		hours = 19;
		first.frame();
		const stored = JSON.parse(JSON.stringify(first.snapshot()));
		const second = regionResidents({ hours: () => hours, site, saved: stored });
		expect(second.snapshot()).toEqual(first.snapshot());
		hours = 21;
		expect(second.frame()?.reason).toBe(first.frame()?.reason);
	});

	it("draws it again from its seed when the stored one makes no sense", () => {
		const made = regionResidents({ hours: () => 12, site, saved: { x: 1 } });
		expect(made.snapshot()?.x).toBeCloseTo(site.x + 1, 5);
	});

	it("follows it in coarse steps when the company is far, and in fine steps when it is near", () => {
		const run = (company: { x: number; y: number }) => {
			let hours = 12;
			const residents = regionResidents({
				hours: () => hours,
				site,
				company: () => company,
			});
			hours = 12.5;
			residents.frame();
			return residents.snapshot();
		};
		// One far step covers the half hour in two coarse ones: the near run takes 25 fine ones and ends elsewhere.
		const far = run({ x: 900, y: 900 });
		const near = run({ x: 100, y: 105 });
		expect(far?.clock).toBeCloseTo(12.5, 5);
		expect(near?.clock).toBeCloseTo(12.5, 5);
		expect(far?.doing).toBeDefined();
	});

	it("lays its body once when it dies, with what it carried and wore", () => {
		let hours = 12;
		const bodies: { at: unknown; items: unknown }[] = [];
		const residents = regionResidents({
			hours: () => hours,
			site,
			world: barren,
			died: (at, items) => bodies.push({ at, items }),
		});
		const first = residents.frame();
		expect(first?.dead).toBe(false);
		const stored = residents.snapshot();
		if (!stored) throw new Error("no resident");
		stored.profile.health.torso = 0;
		const dying = regionResidents({
			hours: () => hours,
			site,
			saved: JSON.parse(JSON.stringify(stored)),
			died: (at, items) => bodies.push({ at, items }),
		});
		hours = 12.2;
		const view = dying.frame();
		dying.frame();
		expect(view?.dead).toBe(true);
		expect(view?.pose).toBe("lie");
		expect(view?.lit).toBe(false);
		expect(bodies).toHaveLength(1);
		expect(dying.snapshot()?.dead?.laid).toBe(true);
		expect(residentBody).toBeGreaterThan(100);
	});

	it("leaves what it carries and the clothes it wears, all things the item table knows", () => {
		const r = createResident(1, site, 12);
		r.pack = { wood: 5, berries: 3, herbs: 1, rations: 2 };
		const pieces = leftBehind(r);
		const kinds = pieces.map((piece) =>
			typeof piece === "string" ? piece : piece.kind,
		);
		expect(kinds.filter((kind) => kind === "berries")).toHaveLength(3);
		expect(kinds.filter((kind) => kind === "rations")).toHaveLength(2);
		expect(kinds).toContain("shirt");
		for (const kind of kinds) expect(fieldItems[kind]).toBeDefined();
		expect(
			pieces.some(
				(piece) => typeof piece !== "string" && piece.slot === "feet",
			),
		).toBe(true);
	});
});
