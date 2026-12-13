import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { updateItemHashes } from "./update-item-hashes.mjs";

function setup() {
	const folder = mkdtempSync(join(tmpdir(), "item-hashes-"));
	const file = join(folder, "item.bin");
	writeFileSync(file, "abc");
	const table = join(folder, "THIRD_PARTY.md");
	return { file, table };
}

test("the hash of an item file replaces the one in its THIRD_PARTY row", () => {
	const { file, table } = setup();
	writeFileSync(
		table,
		`| \`${file}\` | source | note, SHA-256 \`${"0".repeat(64)}\` |\n`,
	);
	const hashes: Record<string, string> = updateItemHashes([file], table);
	expect(hashes[file]).toBe(
		"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
	);
	expect(readFileSync(table, "utf8")).toContain(hashes[file] ?? "");
});

test("a file without a row is an error", () => {
	const { file, table } = setup();
	writeFileSync(table, "| nothing |\n");
	expect(() => updateItemHashes([file], table)).toThrow("No THIRD_PARTY row");
});
