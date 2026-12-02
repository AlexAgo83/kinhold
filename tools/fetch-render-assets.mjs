import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { modelManifest } from "../src/render/model-manifest.ts";

// The compact GLBs ship with the checkout so builds and playtests work offline.
for (const { output, sha256 } of modelManifest) {
	const bytes = await readFile(new URL(`../${output}`, import.meta.url));
	if (createHash("sha256").update(bytes).digest("hex") !== sha256)
		throw new Error(`Model checksum mismatch: ${output}`);
	console.log(`Verified ${output}`);
}
