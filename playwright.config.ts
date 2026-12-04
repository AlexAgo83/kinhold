import { mkdirSync } from "node:fs";
import { defineConfig } from "@playwright/test";

mkdirSync(".cache", { recursive: true });
const url = "http://localhost:4173";

export default defineConfig({
	testDir: "./tools",
	testMatch: "*.browser.spec.ts",
	fullyParallel: true,
	workers: 4,
	// WebGL runs on SwiftShader: a CI runner needs well over the 30 s default for model sweeps and region loads.
	timeout: 120_000,
	projects: [
		{
			name: "pages",
			testIgnore:
				/(?:ford|model-viewer|idle-poses|daylight|region|playtest)\.browser\.spec\.ts/,
		},
		// Keep the model sweep and the Ford's WebGL scene from contending for SwiftShader.
		{
			name: "model-viewer",
			testMatch: /(?:model-viewer|idle-poses|daylight)\.browser\.spec\.ts/,
			dependencies: ["pages"],
			workers: 1,
		},
		// Thistlewake renders slowly under SwiftShader: its specs run one at a time, after the model sweep, so
		// two heavy WebGL scenes never share the runner.
		{
			name: "region",
			testMatch: "region.browser.spec.ts",
			dependencies: ["model-viewer"],
			workers: 1,
		},
		{
			name: "ford",
			testMatch: "ford.browser.spec.ts",
			dependencies: ["region"],
		},
		{
			name: "playtest",
			testMatch: "playtest.browser.spec.ts",
			dependencies: ["ford"],
			fullyParallel: false,
		},
	],
	use: {
		baseURL: url,
		// A CI failure keeps its trace (console, network, DOM) in the uploaded test results.
		trace: "retain-on-failure",
		launchOptions: {
			args: [
				"--disable-gpu",
				"--use-angle=swiftshader",
				"--enable-unsafe-swiftshader",
			],
		},
	},
	webServer: [
		{
			command: "npm exec -- vite preview --strictPort --host localhost",
			url,
		},
		{
			command: "npm run dev -- --strictPort --host localhost --port 4174",
			url: "http://localhost:4174",
		},
		{
			command: "npm run playtest:serve",
			url: "http://localhost:4175/healthz",
			env: {
				PLAYTEST_ORIGIN: "http://localhost:4175",
				PLAYTEST_REGION: "local",
				PLAYTEST_DATABASE_PATH: ".cache/playtest-preview.sqlite",
				PLAYTEST_INVITES: ["first", "second", "third"]
					.map((round) => `fake-playtest-${round}-round-invite`)
					.join(","),
				PLAYTEST_SIGNING_KEY: "fake-local-only-playtest-signing-key",
				PLAYTEST_RELEASE: "v0.2.0-playtest.1",
				PORT: "4175",
			},
		},
	],
});
