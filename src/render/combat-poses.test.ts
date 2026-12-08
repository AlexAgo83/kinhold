import { describe, expect, it } from "vitest";
import {
	combatPoses,
	hop,
	hopTime,
	missCue,
	replays,
	strikeCue,
} from "./combat-poses";

describe("combat poses", () => {
	it("swings each weapon its own way", () => {
		expect(strikeCue("sword")).toBe("strike");
		expect(strikeCue("knife")).toBe("stab");
		expect(strikeCue("fists")).toBe("punch");
		expect(strikeCue("bite")).toBe("strike");
	});

	it("blocks when holding or out-parrying, dodges otherwise, and a wolf always dodges", () => {
		expect(missCue(false, true, 0, 9)).toBe("parry");
		expect(missCue(false, false, 5, 4)).toBe("parry");
		expect(missCue(false, false, 3, 4)).toBe("dodge");
		expect(missCue(true, true, 9, 0)).toBe("dodge");
	});

	it("hops a wolf back and up, and lands it where it stood", () => {
		expect(hop(hopTime)).toEqual({ back: 0, up: 0 });
		expect(hop(hopTime / 2).back).toBeCloseTo(0.4);
		expect(hop(hopTime / 2).up).toBeCloseTo(0.25);
		expect(hop(0).back).toBeCloseTo(0);
		expect(hop(-50).up).toBeCloseTo(0);
	});

	it("replays a hostile's swing while it keeps fighting, and not a member's", () => {
		for (const swing of ["strike", "stab", "punch"]) {
			expect(replays(swing, true, false)).toBe(true);
			expect(replays(swing, false, false)).toBe(false);
		}
		expect(replays("strike", false, true)).toBe(true);
		expect(replays("parry", true, false)).toBe(false);
	});

	it("plays the kneel and the chest lid once, crossfaded like a swing", () => {
		expect(combatPoses.has("kneel")).toBe(true);
		expect(combatPoses.has("open")).toBe(true);
		expect(replays("kneel", true, false)).toBe(false);
		expect(replays("open", true, false)).toBe(false);
	});
});
