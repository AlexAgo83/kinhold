import { execFileSync } from "node:child_process";
import {
	copyFileSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { repositoryFiles } from "./repository-files.mjs";

const scratch = mkdtempSync(join(tmpdir(), "kinfall-scan-"));
try {
	for (const path of repositoryFiles()) {
		if (lstatSync(path).isSymbolicLink())
			throw new Error(`Symbolic links cannot be published: ${path}`);
		const target = join(scratch, path);
		mkdirSync(dirname(target), { recursive: true });
		copyFileSync(path, target);
	}
	const localBinary = ".cache/bin/gitleaks";
	execFileSync(
		existsSync(localBinary) ? localBinary : "gitleaks",
		["dir", "--redact", "--no-banner", scratch],
		{ stdio: "inherit" },
	);
} finally {
	rmSync(scratch, { recursive: true, force: true });
}
