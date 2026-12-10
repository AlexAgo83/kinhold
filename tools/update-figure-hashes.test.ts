import { createHash } from "node:crypto";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { figures, updateFigureHashes } from "./update-figure-hashes.mjs";

const old = "0".repeat(64);
const folders: string[] = [];
afterEach(() => {
	for (const folder of folders.splice(0))
		rmSync(folder, { recursive: true, force: true });
});

function repository() {
	const root = mkdtempSync(join(tmpdir(), "kinhold-hashes-"));
	folders.push(root);
	mkdirSync(join(root, "assets/ford"), { recursive: true });
	mkdirSync(join(root, "src/render"), { recursive: true });
	let manifest = "";
	let table = "";
	for (const output of figures) {
		writeFileSync(join(root, output), `bytes of ${output}`);
		manifest += `{\n\toutput: "${output}",\n\tsha256: "${old}",\n},\n`;
		table += `| \`${output}\` | https://example.test | CC0, SHA-256 \`${old}\` |\n`;
	}
	manifest += `{\n\toutput: "assets/ford/deer.glb",\n\tsha256: "${old}",\n},\n`;
	writeFileSync(join(root, "src/render/model-manifest.ts"), manifest);
	writeFileSync(join(root, "THIRD_PARTY.md"), table);
	return root;
}

test("rewrites the hash of both figures in the manifest and the table", () => {
	const root = repository();
	const hashes = updateFigureHashes(root);
	const manifest = readFileSync(
		join(root, "src/render/model-manifest.ts"),
		"utf8",
	);
	const table = readFileSync(join(root, "THIRD_PARTY.md"), "utf8");
	for (const output of figures) {
		const hash = createHash("sha256")
			.update(`bytes of ${output}`)
			.digest("hex");
		expect((hashes as Record<string, string>)[output]).toBe(hash);
		expect(manifest).toContain(`output: "${output}",\n\tsha256: "${hash}"`);
		expect(table).toContain(`SHA-256 \`${hash}\``);
	}
	// Other models keep their own hash.
	expect(manifest).toContain(
		`output: "assets/ford/deer.glb",\n\tsha256: "${old}"`,
	);
});

test("a second run changes nothing", () => {
	const root = repository();
	updateFigureHashes(root);
	const once = readFileSync(join(root, "THIRD_PARTY.md"), "utf8");
	updateFigureHashes(root);
	expect(readFileSync(join(root, "THIRD_PARTY.md"), "utf8")).toBe(once);
});

test("refuses a manifest without the figure", () => {
	const root = repository();
	writeFileSync(join(root, "src/render/model-manifest.ts"), "");
	expect(() => updateFigureHashes(root)).toThrow(/No manifest entry/);
});
