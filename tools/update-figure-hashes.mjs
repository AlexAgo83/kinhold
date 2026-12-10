/**
 * Recomputes the sha256 of the two figure GLBs and rewrites the model manifest and the figure rows of
 * THIRD_PARTY.md, so a rebuilt figure never needs its hashes copied by hand.
 *   node tools/update-figure-hashes.mjs [root]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const figures = [
	"assets/ford/man-average-outfit.glb",
	"assets/ford/woman-average-outfit.glb",
];

const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Rewrites the hashes under `root`; returns the new hash of each figure. */
export function updateFigureHashes(root = ".") {
	const manifestPath = join(root, "src/render/model-manifest.ts");
	const tablePath = join(root, "THIRD_PARTY.md");
	let manifest = readFileSync(manifestPath, "utf8");
	let table = readFileSync(tablePath, "utf8");
	const hashes = {};
	for (const output of figures) {
		const hash = createHash("sha256")
			.update(readFileSync(join(root, output)))
			.digest("hex");
		hashes[output] = hash;
		const entry = new RegExp(
			`(output: "${literal(output)}",\\s*sha256: ")[0-9a-f]{64}(")`,
		);
		if (!entry.test(manifest))
			throw new Error(`No manifest entry for ${output}`);
		manifest = manifest.replace(entry, `$1${hash}$2`);
		const row = new RegExp(
			`^(\\| \`${literal(output)}\` \\|.*SHA-256 \`)[0-9a-f]{64}(\`)`,
			"m",
		);
		if (!row.test(table)) throw new Error(`No THIRD_PARTY row for ${output}`);
		table = table.replace(row, `$1${hash}$2`);
	}
	writeFileSync(manifestPath, manifest);
	writeFileSync(tablePath, table);
	return hashes;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	const hashes = updateFigureHashes(process.argv[2] ?? ".");
	for (const [output, hash] of Object.entries(hashes))
		console.log(`${hash}  ${output}`);
}
