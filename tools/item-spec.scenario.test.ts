import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

/** Loads a specs file through tools/animation/item_spec.py (no Blender needed): the error text, or "ok". */
function load(path?: string): string {
	const code = [
		"import sys; sys.path.insert(0, 'tools/animation')",
		"import item_spec",
		`try: item_spec.load(${path ? JSON.stringify(path) : ""}); print('ok')`,
		"except ValueError as error: print(error)",
	].join("\n");
	return execFileSync("python3", ["-c", code], { encoding: "utf8" }).trim();
}

const weapons = {
	sword: { blade: [1, 1, 1], guard: [1, 1], grip: [1, 1], sheath: [1, 1, 1] },
};

function specs(items: object): string {
	const path = join(mkdtempSync(join(tmpdir(), "specs-")), "specs.json");
	writeFileSync(path, JSON.stringify({ weapons, items }));
	return path;
}

test("the item specs of the repository load", () => {
	expect(load()).toBe("ok");
});

test("a spec with an unknown primitive, a missing field or no parts is refused by name", () => {
	expect(
		load(
			specs({ x: { name: "item-x", parts: [{ op: "cone", colour: "iron" }] } }),
		),
	).toContain("unknown primitive 'cone'");
	expect(
		load(
			specs({ x: { name: "item-x", parts: [{ op: "box", colour: "iron" }] } }),
		),
	).toContain("item x, part 0 (box)");
	expect(load(specs({ x: { name: "item-x", parts: [] } }))).toContain("item x");
});
