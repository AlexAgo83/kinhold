import { expect, test } from "vitest";
import { frameStatistics } from "./region-timing";

test("summarizes frame times without reordering the spike graph", () => {
	const times = [120, ...Array.from({ length: 18 }, () => 10), 50];
	expect(frameStatistics(times)).toEqual({ median: 10, p95: 50 });
	expect(times[0]).toBe(120);
	expect(frameStatistics([6, 12])).toEqual({ median: 9, p95: 12 });
	expect(frameStatistics([12])).toEqual({ median: 12, p95: 12 });
	expect(frameStatistics([])).toBeUndefined();
});
