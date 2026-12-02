import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { repositoryFiles } from "./repository-files.mjs";

test("requires a source and license for every asset", () => {
	const table = readFileSync("THIRD_PARTY.md", "utf8");
	const entries = new Set(
		[
			...table.matchAll(
				/^\|[ \t]+`(assets\/[^\x60]+)`[ \t]+\|[ \t]+https?:\/\/[^\s|]+[ \t]+\|[ \t]+[^\s|][^|\r\n]*[ \t]+\|$/gm,
			),
		].map((match) => match[1]),
	);
	const missing = repositoryFiles().filter(
		(path) => path.startsWith("assets/") && !entries.has(path),
	);
	expect(missing).toEqual([]);
});
