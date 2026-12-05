import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { build } from "vite";
import { afterAll, beforeAll, expect, test } from "vitest";
import { APP_VERSION } from "../src/app/version";
import { onDemand } from "../vite.config";

const dist = mkdtempSync(join(tmpdir(), "kinfall-build-"));

beforeAll(async () => {
	await build({ build: { outDir: dist }, logLevel: "error" });
}, 60_000);

afterAll(() => rmSync(dist, { recursive: true, force: true }));

test("ships every linked icon at its declared PNG size", () => {
	const html = readFileSync(join(dist, "index.html"), "utf8");
	const icons = [
		...html.matchAll(
			/<link\b(?=[^>]*\brel="(?:icon|apple-touch-icon)")[^>]*>/g,
		),
	];
	expect(icons).toHaveLength(3);
	for (const [link] of icons) {
		const path = link.match(/\bhref="([^"]+)"/)?.[1];
		const size = Number(link.match(/\bsizes="(\d+)x\1"/)?.[1]);
		expect(path).toMatch(/^\/[^/]+\.png$/);
		const png = readFileSync(join(dist, path ?? ""));
		expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
		expect(png.readUInt32BE(16)).toBe(size);
		expect(png.readUInt32BE(20)).toBe(size);
	}
});

test("emits build metadata and precaches the code and leaves the heavy media on demand", () => {
	const metadata = JSON.parse(readFileSync(join(dist, "version.json"), "utf8"));
	expect(metadata).toEqual({
		version: APP_VERSION,
		commit: expect.stringMatching(/^(?:[a-f0-9]{40}|unknown)$/i),
		build: expect.stringMatching(/^kinfall-[a-f0-9-]{36}$/),
	});
	const worker = readFileSync(join(dist, "service-worker.js"), "utf8");
	expect(worker).toContain(`const BUILD = ${JSON.stringify(metadata.build)};`);
	const list = worker.match(/^const FILES = (.+);$/m)?.[1] ?? "null";
	const output = readdirSync(dist, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map(
			(entry) =>
				`/${relative(dist, join(entry.parentPath, entry.name)).replaceAll("\\", "/")}`,
		)
		.filter((path) => path !== "/version.json" && path !== "/service-worker.js")
		.sort();
	expect(JSON.parse(list)).toEqual(
		output.filter((path) => !onDemand.test(path)),
	);
	expect(output.some((path) => onDemand.test(path))).toBe(true);
	expect(output).toContain("/index.html");
	expect(output.some((path) => /^\/assets\/.*\.js$/.test(path))).toBe(true);
});
