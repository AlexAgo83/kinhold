import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	readFile,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import asset from "./render-assets.json" with { type: "json" };

const output = fileURLToPath(new URL(`../${asset.output}`, import.meta.url));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const cached = await readFile(output).catch((error) => {
	if (error.code !== "ENOENT") throw error;
});
if (cached && sha256(cached) === asset.sha256) {
	console.log(`Verified ${asset.output}`);
} else {
	await mkdir(dirname(output), { recursive: true });
	const scratch = await mkdtemp(join(dirname(output), ".download-"));
	try {
		const response = await fetch(asset.source, {
			signal: AbortSignal.timeout(60_000),
		});
		if (!response.ok)
			throw new Error(`Asset download returned HTTP ${response.status}.`);
		const archive = Buffer.from(await response.arrayBuffer());
		if (sha256(archive) !== asset.archiveSha256)
			throw new Error("Asset archive checksum mismatch.");
		const zip = join(scratch, "asset.zip");
		await writeFile(zip, archive);
		const member = execFileSync(
			"unzip",
			["-p", zip, asset.member.replaceAll("[", "[[]")],
			{
				maxBuffer: 32 * 1024 * 1024,
			},
		);
		if (sha256(member) !== asset.sha256)
			throw new Error("Humanoid GLB checksum mismatch.");
		const staged = join(scratch, basename(output));
		await writeFile(staged, member);
		await rename(staged, output);
		console.log(`Fetched and verified ${asset.output}`);
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
}
