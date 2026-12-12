import { spawnSync } from "node:child_process";

const npm = process.env.npm_execpath;
if (!npm) throw new Error("Run validation with npm run ci.");
const steps = [
	["Version", process.execPath, "tools/check-version.mjs"],
	["Biome", process.execPath, npm, "run", "lint"],
	["TypeScript", process.execPath, npm, "run", "typecheck"],
	[
		"Unit and simulation tests",
		process.execPath,
		npm,
		"test",
		"--",
		"src",
		"server",
		"content",
		"--coverage",
	],
	[
		"Architecture",
		process.execPath,
		npm,
		"test",
		"--",
		"tools/architecture.test.ts",
	],
	[
		"Handedness baseline",
		process.execPath,
		npm,
		"test",
		"--",
		"tools/handedness-baseline.scenario.test.ts",
	],
	[
		"Capture themes",
		process.execPath,
		npm,
		"test",
		"--",
		"tools/capture-themes.test.ts",
	],
	["Changelog", process.execPath, npm, "test", "--", "tools/changelog.test.ts"],
	["Privacy", process.execPath, npm, "test", "--", "tools/privacy.test.ts"],
	[
		"Localization and asset licenses",
		process.execPath,
		npm,
		"test",
		"--",
		"tools/localization.test.ts",
		"tools/third-party.test.ts",
	],
	["Knip", process.execPath, npm, "run", "check:dependencies"],
	["Logics lint", "logics-manager", "lint", "--require-status"],
	["Logics audit", "logics-manager", "audit", "--group-by-doc"],
	["Logics localization", "logics-manager", "i18n", "validate"],
	["Gitleaks", process.execPath, "tools/scan-secrets.mjs"],
	[
		"Build output",
		process.execPath,
		npm,
		"test",
		"--",
		"tools/build-output.test.ts",
	],
	["Build", process.execPath, npm, "run", "build"],
	["Browser smoke", process.execPath, npm, "run", "test:browser"],
	["Code map", process.execPath, "tools/generate-map.mjs"],
];

// GitHub Actions runs the browser projects in their own jobs, one runner each: `npm run ci -- --no-browser` skips them here.
const browser = !process.argv.includes("--no-browser");
// The pre-push hook names the steps a machine cannot run (a missing Gitleaks binary); GitHub Actions never sets this.
const skipped = (process.env.KH_CI_SKIP ?? "").split(",").filter(Boolean);
for (const [label, command, ...args] of steps) {
	if (label === "Browser smoke" && !browser) continue;
	if (skipped.includes(label)) {
		console.log(`${label}: skipped here, GitHub Actions runs it`);
		continue;
	}
	const result = spawnSync(command, args, {
		encoding: "utf8",
		maxBuffer: 8 * 1024 * 1024,
	});
	if (result.status !== 0) {
		console.error(`${label}: FAILED`);
		if (result.stdout) process.stderr.write(result.stdout);
		if (result.stderr) process.stderr.write(result.stderr);
		if (result.error) console.error(result.error.message);
		process.exit(result.status ?? 1);
	}
	console.log(`${label}: OK`);
}
