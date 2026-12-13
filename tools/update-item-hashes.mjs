/**
 * Writes the SHA-256 of game-items.glb and of the named item icons into THIRD_PARTY.md.
 *   node tools/update-item-hashes.mjs kebab-id [kebab-id...]
 * An id starting with `helmet-` names a modelled helmet GLB in assets/ford/gear instead of an icon.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Rewrites the hash of each file in its THIRD_PARTY.md row; a file without a row is an error. */
export function updateItemHashes(files, table = "THIRD_PARTY.md") {
	let text = readFileSync(table, "utf8");
	const hashes = {};
	for (const file of files) {
		const hash = createHash("sha256").update(readFileSync(file)).digest("hex");
		hashes[file] = hash;
		const row = new RegExp(
			`^(\\| \`${literal(file)}\` \\|.*SHA-256 \`)[0-9a-f]{64}(\`)`,
			"m",
		);
		if (!row.test(text)) throw new Error(`No THIRD_PARTY row for ${file}`);
		text = text.replace(row, `$1${hash}$2`);
	}
	writeFileSync(table, text);
	return hashes;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	const files = [
		"assets/ford/items/game-items.glb",
		...process.argv
			.slice(2)
			.map((id) =>
				id.startsWith("helmet-")
					? `assets/ford/gear/${id}.glb`
					: `assets/ui/items/${id}.webp`,
			),
	];
	for (const [file, hash] of Object.entries(updateItemHashes(files)))
		console.log(`${hash}  ${file}`);
}
