import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";

// Include pending additions so the local command checks the same files after checkout in CI.
export function repositoryFiles() {
	const paths = execFileSync(
		"git",
		["ls-files", "-z", "--cached", "--others", "--exclude-standard"],
		{
			encoding: "utf8",
		},
	);
	return [...new Set(paths.split("\0").filter(Boolean))]
		.filter((path) => lstatSync(path, { throwIfNoEntry: false }))
		.sort();
}
