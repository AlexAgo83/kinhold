import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";

const bin = mkdtempSync(join(tmpdir(), "kinfall-ssh-"));
// A build host that answers nothing: the script gets past its own guards, then stops at the missing REMOTE_DONE.
writeFileSync(join(bin, "ssh"), "#!/bin/sh\ncat >/dev/null\nexit 0\n");
chmodSync(join(bin, "ssh"), 0o755);
afterAll(() => rmSync(bin, { recursive: true, force: true }));

function run(args: string[], env: Record<string, string> = {}) {
	return spawnSync("bash", ["tools/build-figures.sh", ...args], {
		encoding: "utf8",
		env: {
			PATH: `${bin}:${process.env.PATH}`,
			KINFALL_BUILD_HOST: "build@host",
			...env,
		},
	});
}

test("refuses a full export without a passing checks-only or sweep run", () => {
	const result = run([]);
	expect(result.status).toBe(1);
	expect(result.stderr).toContain("No passing checks-only or sweep run");
});

test("lets KH_SKIP_RECEIPT export with a warning", () => {
	const result = run([], { KH_SKIP_RECEIPT: "1" });
	expect(result.stderr).toContain("WARNING: no passing checks-only");
	expect(result.stderr).toContain("Remote build did not finish");
});

test("starts a sweep and a checks-only run without a receipt", () => {
	for (const result of [
		run(["--sweep", "TORSO_WIDEST=1.2,1.3"]),
		run([], { KH_CHECKS_ONLY: "1" }),
	]) {
		expect(result.stderr).not.toContain("No passing checks-only");
		expect(result.stderr).toContain("Remote build did not finish");
	}
});

test("refuses an unknown option", () => {
	expect(run(["--sweeep"]).status).toBe(2);
});
