import { lanternfell } from "./biome-lantern";
import { smoothstep } from "./biome-profile";
import { biomeWeightsAt, coarseHeightAt } from "./coarse-field";
import {
	type RoadHit,
	roadGradeReach,
	roadSegments,
	type Waterways,
} from "./polylines";
import { biomeIds } from "./world-plan";

/**
 * The graded road of Lanternfell (M-1988). The massifs of Lanternfell rise far steeper than a road can
 * climb, so the ground along a plan road is blended towards a graded profile: the height of the
 * highland ground sampled along the road, then limited to `maxGrade` between samples. Where the ground
 * is gentler than the limit the profile is the ground (lightly smoothed); where it is steeper the
 * profile climbs at the limit and the road cuts into the hill or rides above it, the ground meeting it
 * over the grade reach. Heights only: every function is pure in (seed, point) and uses the exact
 * operations of the determinism kit (no square root: a step length is a close estimate).
 */

/** The steepest climb of a graded road, as rise over run: a little above 14 degrees. */
export const maxGrade = 0.25;
/** Samples per road segment (a segment is a piece of at most about 360 m). */
const perSegment = 8;
/** Passes of the limit, forward then backward, so the profile settles. */
const passes = 6;
/** Within this many metres of the road the ground is the graded profile; it meets the hill beyond. */
const bedHalf = 6;

const lanternIndex = biomeIds.indexOf("lanternfell");

/** The graded heights at the start and the end of every road segment, per seed (kept with its waterways). */
const grades = new WeakMap<Waterways, Float64Array>();

/** A close estimate of a length from its two runs, without a square root (within 4 percent). */
function length(dx: number, dy: number): number {
	const a = Math.abs(dx);
	const b = Math.abs(dy);
	return Math.max(a, b) + 0.41 * Math.min(a, b);
}

/** The highland ground at a point: the coarse field plus the ridges of the Lanternfell profile. */
function highland(seed: number, x: number, y: number): number {
	const weights = biomeWeightsAt(seed, x, y);
	const base = coarseHeightAt(seed, x, y, weights);
	const weight = weights[lanternIndex] as number;
	if (weight <= 0) return base;
	return (
		base +
		weight * lanternfell.offset(seed, x, y, base, lanternfell.mask(seed, x, y))
	);
}

function gradesOf(seed: number, waters: Waterways): Float64Array {
	const known = grades.get(waters);
	if (known) return known;
	const segments = roadSegments(waters);
	const count = segments.length / 4;
	const result = new Float64Array(count * 2);
	let first = 0;
	while (first < count) {
		// A chain is the run of segments that join end to start.
		let last = first;
		while (
			last + 1 < count &&
			segments[last * 4 + 2] === segments[(last + 1) * 4] &&
			segments[last * 4 + 3] === segments[(last + 1) * 4 + 1]
		)
			last++;
		const samples = (last - first + 1) * perSegment + 1;
		const raw = new Float64Array(samples);
		const step = new Float64Array(samples - 1);
		for (let segment = first; segment <= last; segment++) {
			const at = segment * 4;
			const ax = segments[at] as number;
			const ay = segments[at + 1] as number;
			const dx = (segments[at + 2] as number) - ax;
			const dy = (segments[at + 3] as number) - ay;
			for (let k = 0; k <= perSegment; k++) {
				const sample = (segment - first) * perSegment + k;
				if (k > 0 || segment === first)
					raw[sample] = highland(
						seed,
						ax + (dx * k) / perSegment,
						ay + (dy * k) / perSegment,
					);
				if (k < perSegment) step[sample] = length(dx, dy) / perSegment;
			}
		}
		const grade = limitGrade(raw, step);
		for (let segment = first; segment <= last; segment++) {
			const sample = (segment - first) * perSegment;
			result[segment * 2] = grade[sample] as number;
			result[segment * 2 + 1] = grade[sample + perSegment] as number;
		}
		first = last + 1;
	}
	grades.set(waters, result);
	return result;
}

/** The profile nearest to `raw` whose climb between two samples stays within the limit (settled by passes). */
export function limitGrade(
	raw: Float64Array,
	step: Float64Array,
): Float64Array {
	const grade = Float64Array.from(raw);
	const size = grade.length;
	// A light smoothing first, so a crest or a noise spike does not set the line.
	for (let k = 1; k < size - 1; k++)
		grade[k] =
			0.25 * (raw[k - 1] as number) +
			0.5 * (raw[k] as number) +
			0.25 * (raw[k + 1] as number);
	for (let pass = 0; pass < passes; pass++) {
		for (let k = 1; k < size; k++) {
			const reach = maxGrade * (step[k - 1] as number);
			const before = grade[k - 1] as number;
			grade[k] = Math.min(
				Math.max(grade[k] as number, before - reach),
				before + reach,
			);
		}
		for (let k = size - 2; k >= 0; k--) {
			const reach = maxGrade * (step[k] as number);
			const after = grade[k + 1] as number;
			grade[k] = Math.min(
				Math.max(grade[k] as number, after - reach),
				after + reach,
			);
		}
	}
	return grade;
}

/** The graded road height at the place of a hit, in metres. */
export function gradedHeight(
	seed: number,
	waters: Waterways,
	hit: RoadHit,
): number {
	const all = gradesOf(seed, waters);
	const from = all[hit.segment * 2] as number;
	const to = all[hit.segment * 2 + 1] as number;
	return from + (to - from) * hit.t;
}

/** How much of the graded road a point takes: all of it within the bed, none at the grade reach. */
export function gradeWeight(distanceSquared: number): number {
	return (
		1 -
		smoothstep(
			bedHalf * bedHalf,
			roadGradeReach * roadGradeReach,
			distanceSquared,
		)
	);
}
