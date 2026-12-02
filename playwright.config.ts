import { defineConfig } from "@playwright/test";

const url = "http://localhost:4173";

export default defineConfig({
	testDir: "./tools",
	testMatch: "*.browser.spec.ts",
	fullyParallel: true,
	projects: [
		{ name: "pages", testIgnore: "ford.browser.spec.ts" },
		// The Ford renders a full WebGL scene in SwiftShader; alongside other pages it starves their fixed-clock runs.
		{
			name: "ford",
			testMatch: "ford.browser.spec.ts",
			dependencies: ["pages"],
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
	],
});
