import { spawnSync } from "node:child_process";

// The browser projects run one after the other (two heavy WebGL scenes never share a machine), but a failing
// project no longer hides the ones after it: Playwright skips every dependent of a failed project, and one red
// spec used to blind the other 48. Each project runs on its own, and the run fails at the end if any did.
const projects = ["pages", "model-viewer", "region"];
const extra = process.argv.slice(2);
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

// With arguments (a spec file, --grep, a project) the call is a plain Playwright run.
if (extra.length) {
	process.exit(
		spawnSync(npx, ["playwright", "test", ...extra], { stdio: "inherit" })
			.status ?? 1,
	);
}

const failed = [];
for (const project of projects) {
	const started = Date.now();
	const result = spawnSync(
		npx,
		["playwright", "test", "--no-deps", `--project=${project}`],
		{ stdio: "inherit" },
	);
	const minutes = ((Date.now() - started) / 60_000).toFixed(1);
	console.log(
		`Browser project ${project}: ${result.status === 0 ? "OK" : "FAILED"} in ${minutes} min`,
	);
	if (result.status !== 0) failed.push(project);
}
if (failed.length) {
	console.error(`Browser projects failed: ${failed.join(", ")}`);
	process.exit(1);
}
