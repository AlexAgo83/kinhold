import { describe, expect, it } from "vitest";
import { campName } from "./place-names";

describe("camp names", () => {
	it("gives the same name to the same camp of the same world", () => {
		expect(campName(11, 42)).toBe(campName(11, 42));
	});
	it("gives no two camps of a world the same name", () => {
		for (const seed of [1, 11, 12, 99999]) {
			const names = Array.from({ length: 300 }, (_, camp) =>
				campName(seed, camp),
			);
			expect(new Set(names).size).toBe(names.length);
		}
	});
	it("names other worlds differently and reads as plain words", () => {
		const a = Array.from({ length: 20 }, (_, camp) => campName(11, camp));
		const b = Array.from({ length: 20 }, (_, camp) => campName(12, camp));
		expect(a).not.toEqual(b);
		for (const name of a) expect(name).toMatch(/^[A-Z][a-z]+$/);
	});
});
