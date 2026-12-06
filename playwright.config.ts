import { mkdirSync } from "node:fs";
import { defineConfig } from "@playwright/test";

mkdirSync(".cache", { recursive: true });
const url = "http://localhost:4173";

// SwiftShader needs the heavy WebGL scenes one at a time; a graphics card (KINFALL_GPU) runs three side by side.
const gpuWorkers = process.env.KINFALL_GPU ? 3 : 1;

export default defineConfig({
	testDir: "./tools",
	testMatch: "*.browser.spec.ts",
	fullyParallel: true,
	// The list reporter prints each test duration in the CI log, so the cost of every browser case stays measurable.
	reporter: process.env.CI ? "list" : "line",
	workers: 4,
	// WebGL runs on SwiftShader: a CI runner needs well over the 30 s default for model sweeps and region loads.
	timeout: 120_000,
	projects: [
		{
			name: "pages",
			testIgnore:
				/(?:model-viewer|character-creator|idle-poses|daylight|region(?:-hud|-character-sheet|-feet|-loot|-stance|-swim|-company|-trade|-rest|-fate|-sound|-faces|-capture)?)\.browser\.spec\.ts/,
		},
		// Keep the model sweep and the region's WebGL scene from contending for SwiftShader.
		{
			name: "model-viewer",
			testMatch:
				/(?:model-viewer|character-creator|idle-poses|daylight)\.browser\.spec\.ts/,
			dependencies: ["pages"],
			workers: gpuWorkers,
		},
		// Thistlewake renders slowly under SwiftShader: its specs run one at a time, after the model sweep, so
		// two heavy WebGL scenes never share the runner.
		{
			name: "region",
			testMatch:
				/region(?:-hud|-character-sheet|-feet|-loot|-stance|-swim|-company|-trade|-rest|-fate|-sound|-faces|-capture)?\.browser\.spec\.ts/,
			dependencies: ["model-viewer"],
			workers: gpuWorkers,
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
			command:
				"npm run build -- --mode browser-test --outDir .cache/browser-dist && npm exec -- vite preview --strictPort --host localhost --outDir .cache/browser-dist",
			timeout: 120_000,
			url,
		},
	],
});
