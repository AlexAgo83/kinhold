import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { mapDocument, reachablePaths } from "./code-map.mjs";
import { repositoryFiles } from "./repository-files.mjs";

const sample = [
	"src/sim/a.ts",
	"src/sim/a.test.ts",
	"src/sim/a.scenario.test.ts",
	"src/sim/b.test.ts",
	"src/render/c.ts",
	"tools/d.browser.spec.ts",
	"tools/e.mjs",
	"tools/e.test.ts",
	"assets/skip.json",
	"README.md",
];

test("groups a module with the tests beside it and lists the others on their own", () => {
	const lines = mapDocument(sample).split("\n");
	expect(lines).toContain("- [src/sim/a.ts](../src/sim/a.ts) +test +scenario");
	expect(lines).toContain("- [src/sim/b.test.ts](../src/sim/b.test.ts)");
	expect(lines).toContain("- [src/render/c.ts](../src/render/c.ts)");
	expect(lines).toContain(
		"- [tools/d.browser.spec.ts](../tools/d.browser.spec.ts)",
	);
	expect(lines).toContain("- [tools/e.mjs](../tools/e.mjs) +test");
});

test("reaches every scanned file from the map and nothing else", () => {
	expect(reachablePaths(mapDocument(sample))).toEqual(
		[
			"src/render/c.ts",
			"src/sim/a.scenario.test.ts",
			"src/sim/a.test.ts",
			"src/sim/a.ts",
			"src/sim/b.test.ts",
			"tools/d.browser.spec.ts",
			"tools/e.mjs",
			"tools/e.test.ts",
		].toSorted(),
	);
});

test("the committed map reaches every module and test of the repository", () => {
	const expected = reachablePaths(mapDocument(repositoryFiles()));
	const committed = reachablePaths(readFileSync("docs/map.md", "utf8"));
	expect(committed).toEqual(expected);
	expect(expected.length).toBeGreaterThan(300);
});
