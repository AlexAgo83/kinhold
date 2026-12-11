import { expect, test } from "vitest";
import { saltTint } from "./salt-tint";

test("alpha 255 is no salt and leaves the ground colour alone", () => {
	expect(saltTint(255)).toEqual([1, 1, 1]);
});

test("a full crust brightens the ground and a full pool edge darkens it", () => {
	const crust = saltTint(255 - 15 * 16);
	const pool = saltTint(255 - 15);
	for (const channel of crust) expect(channel).toBeGreaterThan(1.2);
	for (const channel of pool) expect(channel).toBeLessThan(0.8);
});

test("the crust and the pool read from the byte as the generator packs it", () => {
	// The generator packs 255 minus (crust * 16 + pool): half a crust sits between none and full.
	const half = saltTint(255 - 8 * 16);
	const full = saltTint(255 - 15 * 16);
	expect(half[0]).toBeGreaterThan(1);
	expect(half[0]).toBeLessThan(full[0]);
});
