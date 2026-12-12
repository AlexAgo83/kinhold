// The measures of Thistlewake's baked square, kept after the square itself was deleted (M-2067): the tools that
// compared the generated ground with the baked one (thistlewake-profile.mjs, flora-density.mjs) read them from
// tools/reference/thistlewake-baked.json when assets/region/thistlewake is absent. With the baked data present,
// `--save-reference` writes a tool's own section of that file again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = join(root, "tools", "reference", "thistlewake-baked.json");
/** Where the baked square used to be. */
export const bakedDirectory = join(root, "assets", "region", "thistlewake");
/** Whether the baked square is still in the checkout. */
export const bakedPresent = existsSync(join(bakedDirectory, "region.json"));

/** The stored reference: `{ grid, profile, flora }`. */
export function readReference() {
	return JSON.parse(readFileSync(file, "utf8"));
}

/** Writes one section of the reference, keeping the others. */
export function saveReference(section, value) {
	const known = existsSync(file) ? readReference() : {};
	mkdirSync(dirname(file), { recursive: true });
	writeFileSync(
		file,
		`${JSON.stringify({ ...known, [section]: value }, null, "\t")}\n`,
	);
}
