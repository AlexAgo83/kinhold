import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string =>
	readFileSync(new URL(path, import.meta.url), "utf8");

// The pieces are looked at and worn in the idle stance, so the body reference must be measured in it: the import leaves
// the figure in a leaning sneak, which put the head 0.3 units (about 10 cm) too high (2026-12-13).
describe("the body reference", () => {
	it("is measured in the idle stance", () => {
		const script = read("./animation/body_reference.py");
		expect(script).toContain('bpy.data.actions.get("Idle_rig")');
		expect(script).toContain('"pose": "idle"');
	});

	it.each(["man", "woman"])(
		"for the %s was written in the idle stance",
		(body) => {
			const reference = JSON.parse(
				read(`./animation/references/body-${body}.json`),
			) as { pose?: string; rows: { z: number }[] };
			expect(reference.pose).toBe("idle");
			// The skin of the head ends near 0.3 brim units above the helmet's brim plane when standing (0.6 when leaning).
			expect(
				Math.max(
					...reference.rows.filter((row) => row.z < 0.5).map((row) => row.z),
				),
			).toBeLessThan(0.45);
		},
	);
});
