import { expect, test } from "vitest";
import { packSalt } from "./salt-ground";

test("no salt is the full byte, so ground outside Saltmeadow is untouched", () => {
	expect(packSalt(0, 0)).toBe(255);
});

test("crust and pool pack in two nibbles that read back apart", () => {
	const alpha = packSalt(1, 0);
	expect(255 - alpha).toBe(15 * 16);
	expect(255 - packSalt(0, 1)).toBe(15);
	expect(255 - packSalt(1, 1)).toBe(255);
	expect(255 - packSalt(2, -1)).toBe(15 * 16);
	expect(Math.floor((255 - packSalt(0.5, 0.2)) / 16)).toBe(8);
	expect((255 - packSalt(0.5, 0.2)) % 16).toBe(3);
});
