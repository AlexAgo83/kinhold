import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { defineConfig } from "@playwright/test";
import { gpuEnvironment } from "./tools/gpu-guard";

mkdirSync(".cache", { recursive: true });
if (process.env.KINFALL_GPU) gpuEnvironment();
// Each run serves on a port of its own, free when it starts, so runs on a shared host never meet; the
// workers read the same one from the environment. KINFALL_PORT still forces one.
process.env.KINFALL_PORT ||= execFileSync(process.execPath, [
	"-e",
	"const s = require('net').createServer().listen(0, 'localhost', () => { console.log(s.address().port); s.close(); });",
])
	.toString()
	.trim();
const port = process.env.KINFALL_PORT;
const url = `http://localhost:${port}`;

export default defineConfig({
	testDir: "./tools",
	testMatch: "*.browser.spec.ts",
	fullyParallel: true,
	// The list reporter prints each test duration in the CI log, so the cost of every browser case stays measurable.
	reporter: process.env.CI ? "list" : "line",
	workers: 4,
	// WebGL runs on SwiftShader: a CI runner needs well over the 30 s default for model sweeps and region loads.
	timeout: 120_000,
	// With KINFALL_GPU=1 the run stops at once if WebGL turns out to draw on the CPU.
	globalSetup: process.env.KINFALL_GPU ? "./tools/gpu-guard.ts" : undefined,
	projects: [
		{
			name: "pages",
			testIgnore:
				/(?:model-viewer|character-creator|idle-poses|daylight|(?:region(?:-hud|-character-sheet|-feet|-loot|-stance|-swim|-company|-trade|-rest|-fate|-sound|-faces|-capture|-camp)?|world-map))\.browser\.spec\.ts/,
		},
		// Keep the model sweep and the region's WebGL scene from contending for SwiftShader.
		{
			name: "model-viewer",
			testMatch:
				/(?:model-viewer|character-creator|idle-poses|daylight)\.browser\.spec\.ts/,
			dependencies: ["pages"],
			workers: 1,
		},
		// Thistlewake renders slowly under SwiftShader: its specs run one at a time, after the model sweep, so
		// two heavy WebGL scenes never share the runner.
		{
			name: "region",
			testMatch:
				/(?:region(?:-hud|-character-sheet|-feet|-loot|-stance|-swim|-company|-trade|-rest|-fate|-sound|-faces|-capture|-camp)?|world-map)\.browser\.spec\.ts/,
			dependencies: ["model-viewer"],
			workers: 1,
		},
	],
	use: {
		baseURL: url,
		// A CI failure keeps its trace (console, network, DOM) in the uploaded test results.
		trace: "retain-on-failure",
		// KINFALL_GPU=1 (set on the GPU runner) draws with the graphics card through ANGLE; otherwise SwiftShader.
		launchOptions: {
			args: process.env.KINFALL_GPU
				? [
						"--use-gl=angle",
						"--use-angle=gl-egl",
						"--ignore-gpu-blocklist",
						"--enable-gpu",
						// WebGL stays on the card; the page is composited in software, so screenshots never miss a frame.
						"--disable-gpu-compositing",
					]
				: [
						"--disable-gpu",
						"--use-angle=swiftshader",
						"--enable-unsafe-swiftshader",
					],
		},
	},
	webServer: [
		{
			command: `npm run build -- --mode browser-test --outDir .cache/browser-dist && npm exec -- vite preview --strictPort --host localhost --port ${port} --outDir .cache/browser-dist`,
			timeout: 120_000,
			url,
		},
	],
});
