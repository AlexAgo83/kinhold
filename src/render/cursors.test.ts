import { describe, expect, it } from "vitest";
import { allyCursor, type CursorKind, cursorCss, lootCursor } from "./cursors";

describe("cursors", () => {
	it("tells what loot offers: a lid to open, a body or bag to search, a plant or item to pick", () => {
		expect(lootCursor("chest")).toBe("open");
		expect(lootCursor("bag")).toBe("search");
		expect(lootCursor("carcass")).toBe("search");
		for (const kind of ["bush", "herbs", "item"] as const)
			expect(lootCursor(kind)).toBe("pick");
		expect(lootCursor(undefined)).toBe("pick");
	});

	it("heals a fallen ally and trades with a standing one", () => {
		expect(allyCursor(true)).toBe("heal");
		expect(allyCursor(false)).toBe("trade");
	});

	it("draws every cursor as a 32 px picture with its action point, in both themes", () => {
		const kinds: CursorKind[] = [
			"default",
			"move",
			"attack",
			"search",
			"open",
			"pick",
			"heal",
			"trade",
			"denied",
		];
		for (const kind of kinds) {
			const light = cursorCss(kind, false);
			const dark = cursorCss(kind, true);
			expect(light).toMatch(/^url\("data:image\/svg\+xml,/);
			expect(light).not.toBe(dark);
			expect(decodeURIComponent(light)).toContain("#2a2420");
			expect(decodeURIComponent(dark)).toContain("#efe6d2");
		}
		// The arrow acts at its tip, the others at their middle.
		expect(cursorCss("default", false)).toContain(" 6 3,");
		expect(cursorCss("attack", false)).toContain(" 16 16,");
		expect(cursorCss("denied", false)).toContain("not-allowed");
	});
});
