import type { Reporter, TestCase } from "vitest/node";

export default class TestBudgetReporter implements Reporter {
	private readonly violations: string[] = [];
	// CI keeps the strict budgets; the local pre-push hook loosens them so a loaded machine does not block a push.
	private readonly scale = Number(process.env.KH_BUDGET_SCALE ?? 1) || 1;

	onTestRunStart(): void {
		this.violations.length = 0;
	}

	onTestCaseResult(test: TestCase): void {
		const duration = test.diagnostic()?.duration;
		const limit = test.module.relativeModuleId.endsWith(".scenario.test.ts")
			? 2_000 * this.scale
			: 100 * this.scale;
		if (duration !== undefined && duration > limit) {
			this.violations.push(
				`${test.module.relativeModuleId} > ${test.fullName}: ${duration.toFixed(1)} ms exceeded ${limit} ms`,
			);
		}
	}

	onTestRunEnd(): void {
		if (this.violations.length) {
			throw new Error(
				`Per-test time budget exceeded:\n${this.violations.join("\n")}`,
			);
		}
	}
}
