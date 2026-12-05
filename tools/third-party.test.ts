import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { generatedModels } from "../src/render/model-manifest";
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

test("verifies the generated models and their license", () => {
	const table = readFileSync("THIRD_PARTY.md", "utf8");
	// Models sit at the top of assets/ford; flora and ground textures in its folders have table rows only.
	expect(generatedModels.map(({ output }) => output).toSorted()).toEqual(
		repositoryFiles().filter((path) => /^assets\/ford\/[^/]+\.glb$/.test(path)),
	);
	for (const {
		id,
		output,
		source,
		author,
		license,
		sha256,
	} of generatedModels) {
		expect(output).toBe(`assets/ford/${id}.glb`);
		expect(new URL(source).protocol).toBe("https:");
		expect(author).toBeTruthy();
		// The 3D step runs SPAR3D, whose outputs fall under the Stability AI Community License.
		expect(license).toBe("https://stability.ai/community-license-agreement");
		expect(
			createHash("sha256").update(readFileSync(output)).digest("hex"),
		).toBe(sha256);
		const row = table
			.split("\n")
			.find((line) => line.startsWith(`| \`${output}\` |`));
		expect(row).toContain(source);
		expect(row).toContain("Stability AI Community License");
		expect(row).toContain(sha256);
	}
});
