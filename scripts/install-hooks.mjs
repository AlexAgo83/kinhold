import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

// Points this repository's own git config at the versioned hooks; a no-op outside a git checkout.
if (existsSync(".git") && existsSync(".githooks/pre-push")) {
	spawnSync("git", ["config", "core.hooksPath", ".githooks"], {
		stdio: "ignore",
	});
}
