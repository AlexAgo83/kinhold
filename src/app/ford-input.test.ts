import { describe, expect, it } from "vitest";
import { classifyWheel } from "./ford-input";

describe("classifyWheel", () => {
	it("reads a trackpad pinch, a trackpad scroll and a mouse wheel", () => {
		expect(
			classifyWheel({ ctrlKey: true, deltaMode: 0, deltaX: 0, deltaY: 3.5 }),
		).toBe("pinch");
		expect(
			classifyWheel({ ctrlKey: false, deltaMode: 0, deltaX: 4, deltaY: 2 }),
		).toBe("scroll");
		expect(
			classifyWheel({ ctrlKey: false, deltaMode: 0, deltaX: 0, deltaY: 7.25 }),
		).toBe("scroll");
		expect(
			classifyWheel({ ctrlKey: false, deltaMode: 0, deltaX: 0, deltaY: 100 }),
		).toBe("wheel");
		expect(
			classifyWheel({ ctrlKey: false, deltaMode: 1, deltaX: 0, deltaY: 3 }),
		).toBe("wheel");
	});
});
