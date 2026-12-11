import { describe, expect, it } from "vitest";
import { createResident, lit, type Resident, stepResident } from "./resident";

const spot = { x: 100, y: 100 };

/** Runs a resident for `days` from `from` hours, sampling every ten game minutes. */
function live(seed: number, from: number, days: number) {
	const resident = createResident(seed, spot, from);
	const samples: { at: number; resident: Resident; lit: boolean }[] = [];
	for (let at = from; at <= from + days * 24; at += 1 / 6) {
		stepResident(resident, at);
		samples.push({
			at,
			resident: structuredClone(resident),
			lit: lit(resident, at),
		});
	}
	return { resident, samples };
}

describe("a resident over three game days with no one at the controls", () => {
	const { resident, samples } = live(4101, 8, 3);

	it("stays alive with warmth never running out and wood left", () => {
		expect(
			Math.min(...samples.map(({ resident: r }) => r.needs.warmth)),
		).toBeGreaterThan(30);
		expect(
			Math.max(...samples.map(({ resident: r }) => r.needs.fatigue)),
		).toBeLessThan(100);
		expect(resident.needs.hunger).toBe(20);
		expect(resident.wood).toBeGreaterThan(0);
	});

	it("lights a fire at dusk and sleeps by it every night", () => {
		for (const night of [0, 1, 2]) {
			const base = 8 + night * 24;
			const dusk = samples.filter(
				({ at }) => at >= base + 12 && at < base + 14,
			);
			expect(dusk.some(({ lit: burning }) => burning)).toBe(true);
			// Between 23 h and 5 h, it is asleep by the bed for most of the night.
			const dark = samples.filter(
				({ at }) => at >= base + 15 && at < base + 21,
			);
			const asleep = dark.filter(
				({ resident: r }) =>
					r.doing === "sleeping" ||
					r.doing === "lighting" ||
					r.doing === "toFire",
			);
			expect(asleep.length).toBe(dark.length);
			expect(
				dark.filter(({ resident: r }) => r.doing === "sleeping").length,
			).toBeGreaterThan(dark.length / 2);
		}
	});

	it("wakes in the morning and rests its fatigue away", () => {
		const morning = samples.find(({ at }) => Math.abs(at - 32) < 0.01);
		expect(morning?.resident.doing).not.toBe("sleeping");
		expect(morning?.resident.needs.fatigue).toBeLessThan(30);
	});

	it("gives the same three days from the same seed, and other seeds differ in need", () => {
		expect(live(4101, 8, 3).resident).toEqual(resident);
		expect(createResident(7, spot, 8).needs).not.toEqual(
			createResident(4101, spot, 8).needs,
		);
	});

	it("every decision carries a reason", () => {
		expect(samples.every(({ resident: r }) => r.reason.length > 0)).toBe(true);
	});
});
