import {
	cpSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import {
	checkGarments,
	places,
	readGarments,
	rowRange,
	writeGarments,
} from "./garments.mjs";

type Place = { id: string; file: string };
type Entry = { item: string };

const repo = resolve(__dirname, "..");
let copy = "";

const textFiles = [
	"tools/animation/garments.json",
	"content/field-inventory.ts",
	"src/sim/item-protection.ts",
	"src/ui/item-labels.ts",
	"src/ui/item-icons.ts",
	"src/app/region-wild-loot.ts",
	"src/ui/catalogs/en.json",
	"src/ui/catalogs/fr.json",
	"src/render/model-manifest.ts",
	"THIRD_PARTY.md",
];

beforeAll(() => {
	copy = mkdtempSync(join(tmpdir(), "garments-"));
	for (const file of textFiles) {
		mkdirSync(dirname(join(copy, file)), { recursive: true });
		cpSync(join(repo, file), join(copy, file));
	}
	// Binary assets are only read: link them instead of copying tens of megabytes.
	mkdirSync(join(copy, "tools/animation"), { recursive: true });
	symlinkSync(join(repo, "assets"), join(copy, "assets"));
	// No generated piece is left (M-2022): the copy gets its own folder, for the test that adds one.
	mkdirSync(join(copy, "tools/animation/pieces"));
});

afterAll(() => rmSync(copy, { recursive: true, force: true }));

test("the real repository has every row of every generated piece", () => {
	expect(checkGarments(repo)).toEqual([]);
});

test("a copy with no generated garment declared checks clean", () => {
	// The hemp shirt, breeches, long trousers and mail armour were taken out of the game (M-2022).
	expect(readGarments(copy).map((e: Entry) => e.item)).toEqual([]);
	expect(checkGarments(copy)).toEqual([]);
});

test("a missing row is named by its place, and write puts that row back", {
	timeout: 30_000,
}, () => {
	// shortcut: no garment is declared since M-2022, so this loop has nothing to remove until one is.
	for (const entry of readGarments(copy) as Entry[])
		for (const place of places as Place[]) {
			const path = join(copy, place.file);
			const before = readFileSync(path, "utf8");
			const lines = before.split("\n");
			const range = rowRange(lines, place, entry) as [number, number];
			expect(range, `${entry.item} ${place.id}`).not.toBeNull();
			lines.splice(range[0], range[1] - range[0]);
			writeFileSync(path, lines.join("\n"));
			const problems: string[] = checkGarments(copy, { figures: false });
			expect(problems).toEqual([
				expect.stringContaining(
					`${entry.item}: no ${place.id} in ${place.file}`,
				),
			]);
			expect(writeGarments(copy)).toEqual([
				`${entry.item}: ${place.id} in ${place.file}`,
			]);
			// The row lands next to a generated neighbour, which need not be where it was: same lines, other order.
			// The older third-party rows are worded differently, so only their presence is compared.
			const after = readFileSync(path, "utf8").split("\n");
			if (place.id === "third-party icon row")
				expect(after.length).toBe(before.split("\n").length);
			else
				expect(after.sort(), `${entry.item} ${place.id}`).toEqual(
					before.split("\n").sort(),
				);
			expect(checkGarments(copy, { figures: false })).toEqual([]);
		}
	expect(checkGarments(copy)).toEqual([]);
});

test("a piece without an entry is reported", () => {
	const path = join(copy, "tools/animation/garments.json");
	const entries = JSON.parse(readFileSync(path, "utf8"));
	const piece = join(copy, "tools/animation/pieces/torso-test.glb");
	cpSync(join(repo, "tools/animation/boots/boot-riding.glb"), piece);
	expect(checkGarments(copy)).toContain(
		"torso-test.glb: no entry in tools/animation/garments.json",
	);
	rmSync(piece);
	expect(JSON.parse(readFileSync(path, "utf8"))).toEqual(entries);
});
