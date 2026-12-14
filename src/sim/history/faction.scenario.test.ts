import { describe, expect, it } from "vitest";
import type { CampRecord } from "./camp";
import { holdings, pairs, politicsChecksum, politicsOf } from "./faction";

/**
 * Camps on a lattice eight cells apart, standing for a time of their own and then replaced by a new band on the same
 * site, with sizes that rise and fall: a stand-in for a region's camps, so only the politics are under test.
 */
export function lattice(years: number, side = 8): CampRecord[] {
	const camps: CampRecord[] = [];
	for (let y = 0; y < side; y++)
		for (let x = 0; x < side; x++) {
			const cell = (60 + y * 8) * 256 + 60 + x * 8;
			let born = (x * 11 + y * 17) % 40;
			for (let life = 0; born < years; life++) {
				const span = 60 + ((x * 7 + y * 13 + life * 29) % 80);
				const end = Math.min(years + 1, born + span);
				const series = new Uint16Array(years * 4 + 1);
				for (
					let step = born * 4;
					step < end * 4 && step < series.length;
					step++
				)
					series[step] =
						8 + ((Math.floor(step / 4) - born) % 40) + ((x + y) % 7);
				camps.push({
					cell,
					foundedStep: born * 4,
					endStep: end > years ? -1 : end * 4,
					parent: -1,
					endCause: 0,
					peak: 40,
					series,
				});
				born = end + 1 + ((x + life) % 5);
			}
		}
	return camps;
}

describe("the politics of a region", () => {
	it("raises and brings down powers on most seeds, at a measured cost", () => {
		const years = 500;
		const camps = lattice(years);
		let both = 0;
		const lines: string[] = [];
		const t0 = performance.now();
		const seeds = [1, 2, 3, 4, 5];
		for (const seed of seeds) {
			const politics = politicsOf(seed, camps, years);
			const risen = politics.empires.length;
			const fallen = politics.empires.filter((e) => e.fall >= 0).length;
			if (risen > 0 && fallen > 0) both++;
			lines.push(
				`seed ${seed}: ${risen} empires, ${fallen} fallen, ${politics.wars.length} wars, ${politics.tributes.length} tributes, ${politics.raids.length} raids`,
			);
		}
		const ms = performance.now() - t0;
		console.log(
			`CHECK politics 64 camps ${years} years x ${seeds.length} seeds in ${ms.toFixed(0)} ms: ${lines.join(" | ")}`,
		);
		expect(both).toBeGreaterThanOrEqual(4);
		expect(ms).toBeLessThan(1500);
	});

	it("holds every living person in exactly one faction or among the bandits", () => {
		const camps = lattice(120);
		const politics = politicsOf(7, camps, 120);
		for (const year of [0, 60, 120]) {
			let people = 0;
			for (let faction = 0; faction < 4; faction++)
				people += politics.power[year * 4 + faction] as number;
			people += politics.bandits[year] as number;
			const total = camps.reduce(
				(sum, camp) => sum + (camp.series[year * 4] as number),
				0,
			);
			expect(people).toBe(total);
			const held = holdings(politics, camps, year);
			const places = held.reduce(
				(n, h) => n + h.camp + h.hamlet + h.village,
				0,
			);
			expect(places).toBeLessThanOrEqual(camps.length);
		}
		expect(pairs.length).toBe(6);
	});

	it("is pinned for a seed", () => {
		expect(politicsChecksum(politicsOf(3, lattice(200), 200))).toBe(
			-1289939583,
		);
	});
});
