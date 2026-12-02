import { mkdirSync } from "node:fs";
import { defineConfig } from "@playwright/test";

mkdirSync(".cache", { recursive: true });
const url = "http://localhost:4173";

export default defineConfig({
	testDir: "./tools",
	testMatch: "*.browser.spec.ts",
	fullyParallel: true,
	workers: 4,
	projects: [
		{ name: "pages", testIgnore: /(?:ford|playtest)\.browser\.spec\.ts/ },
		// The Ford renders a full WebGL scene in SwiftShader; alongside other pages it starves their fixed-clock runs.
		{
			name: "ford",
			testMatch: "ford.browser.spec.ts",
			dependencies: ["pages"],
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
		launchOptions: {
			args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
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
