import { expect, test } from "vitest";
import { roadGradeReach } from "./polylines";
import { gradeWeight, limitGrade, maxGrade } from "./road-grade";

const steps = (count: number) => new Float64Array(count).fill(10);

test("a gentle profile stays what the ground is, lightly smoothed", () => {
	const raw = Float64Array.from({ length: 12 }, (_, k) => 100 + k * 1.5);
	const grade = limitGrade(raw, steps(11));
	for (let k = 1; k < raw.length - 1; k++)
		expect(Math.abs((grade[k] as number) - (raw[k] as number))).toBeLessThan(
			0.5,
		);
});

test("a steep climb is limited to the grade between every two samples", () => {
	const raw = Float64Array.from({ length: 12 }, (_, k) => 100 + k * 8);
	const grade = limitGrade(raw, steps(11));
	for (let k = 1; k < grade.length; k++)
		expect(
			Math.abs((grade[k] as number) - (grade[k - 1] as number)),
		).toBeLessThanOrEqual(maxGrade * 10 + 1e-9);
	// The road rides below the ground at the top of the climb, never above it at the foot.
	expect(grade[grade.length - 1] as number).toBeLessThan(
		raw[raw.length - 1] as number,
	);
});

test("the graded road is the whole ground on the bed and none of it at the reach", () => {
	expect(gradeWeight(0)).toBe(1);
	expect(gradeWeight(6 * 6)).toBe(1);
	expect(gradeWeight(roadGradeReach * roadGradeReach)).toBe(0);
	expect(gradeWeight(30 * 30)).toBeGreaterThan(0);
	expect(gradeWeight(30 * 30)).toBeLessThan(1);
});
