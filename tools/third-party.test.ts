import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { generatedModels, modelManifest } from "../src/render/model-manifest";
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

test("verifies the model manifest and its third-party attribution", () => {
	const table = readFileSync("THIRD_PARTY.md", "utf8");
	// Models sit at the top of assets/ford; flora and ground textures in its folders have table rows only.
	const listed = [...modelManifest, ...generatedModels].map(
		({ output }) => output,
	);
	expect(listed.toSorted()).toEqual(
		repositoryFiles().filter((path) => /^assets\/ford\/[^/]+\.glb$/.test(path)),
	);
	for (const {
		id,
		output,
		source,
		download,
		author,
		license,
		sha256,
		sourceSha256,
	} of modelManifest) {
		expect(output).toBe(`assets/ford/${id}.glb`);
		expect(new URL(source).protocol).toBe("https:");
		expect(new URL(download).protocol).toBe("https:");
		expect(license).toBe("https://creativecommons.org/publicdomain/zero/1.0/");
		expect(author).toBeTruthy();
		expect(sourceSha256).toMatch(/^[a-f0-9]{64}$/);
		expect(
			createHash("sha256").update(readFileSync(output)).digest("hex"),
		).toBe(sha256);
		const row = table
			.split("\n")
			.find((line) => line.startsWith(`| \`${output}\` |`));
		expect(row).toContain(source);
		expect(row).toContain(author);
		expect(row).toContain("CC0 1.0 Universal");
		expect(row).toContain(sha256);
	}
});

test("verifies the generated models and their license", () => {
	const table = readFileSync("THIRD_PARTY.md", "utf8");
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
