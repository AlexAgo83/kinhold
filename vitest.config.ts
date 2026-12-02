import { defineConfig } from "vitest/config";
import TestBudgetReporter from "./tools/test-budget-reporter.ts";

export default defineConfig({
	test: {
		environment: "node",
		include: [
			"src/**/*.test.ts",
			"tools/**/*.test.ts",
			"server/**/*.test.ts",
			"content/**/*.test.ts",
		],
		reporters: ["default", new TestBudgetReporter()],
		coverage: {
			provider: "v8",
			include: ["src/sim/**/*.ts"],
			exclude: ["**/*.test.ts"],
		},
	},
});
