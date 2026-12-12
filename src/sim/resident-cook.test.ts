import { expect, it } from "vitest";
import { createCamp, stepCamp } from "./resident-camp";
import { potMost } from "./resident-model";
import { restoreCamp, snapshotCamp } from "./resident-save";

const fire = { x: 400, y: 400 };

it("gives a camp of five a cook that cooks the store's rations and leaves them hot at the fire", () => {
	const camp = createCamp(4101, fire, 8, 5);
	camp.stock.rations = 6;
	let cooked = 0;
	let hot = false;
	for (let hour = 8.25; hour < 24; hour += 0.25) {
		stepCamp(camp, hour);
		cooked = Math.max(cooked, camp.stock.pot ?? 0);
		hot ||= camp.residents.some(({ doing }) => doing === "cooking");
	}
	expect(camp.roles).toContain("cook");
	expect(camp.roles.filter((role) => role === "cook")).toHaveLength(1);
	expect(hot).toBe(true);
	expect(cooked).toBeGreaterThan(0);
	expect(cooked).toBeLessThanOrEqual(potMost);
});

it("never leaves more hot rations in the pot than the store holds, and keeps the pot in a save", () => {
	const camp = createCamp(4101, fire, 8, 5);
	camp.stock.rations = 2;
	for (let hour = 8.1; hour < 24; hour += 0.25) {
		stepCamp(camp, hour);
		expect(camp.stock.pot ?? 0).toBeLessThanOrEqual(camp.stock.rations);
	}
	camp.stock.pot = 1;
	camp.stock.rations = Math.max(camp.stock.rations, 1);
	const saved = restoreCamp(snapshotCamp(camp));
	expect(saved?.stock.pot).toBe(1);
});
