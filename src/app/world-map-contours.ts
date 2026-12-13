// Contour lines of the world map: marching squares over the heights of the field, as plan-metre segments.

import { planMinX, planMinY } from "../sim/world/world-plan";
import type { Field } from "./world-field";

type Point = readonly [number, number];

/**
 * The segments (ax, ay, bx, by, in plan metres) where the field crosses each of `levels`, one array per level, one
 * linear cut per cell. A cell is only visited once for all the levels, and skipped when its corners are flat.
 */
export function contourSegments(
	field: Field,
	levels: readonly number[],
): Float64Array[] {
	const { side, cell, metres } = field;
	const out: number[][] = levels.map(() => []);
	for (let row = 0; row < side - 1; row++)
		for (let column = 0; column < side - 1; column++) {
			const a = metres[row * side + column] as number;
			const b = metres[row * side + column + 1] as number;
			const c = metres[(row + 1) * side + column] as number;
			const d = metres[(row + 1) * side + column + 1] as number;
			const low = Math.min(a, b, c, d);
			const high = Math.max(a, b, c, d);
			const x0 = planMinX + column * cell;
			const y0 = planMinY + row * cell;
			for (let k = 0; k < levels.length; k++) {
				const level = levels[k] as number;
				if (level <= low || level > high) continue;
				const cut = (p: number, q: number) => (level - p) / (q - p);
				// The cuts on the four edges: south (a-b), north (c-d), west (a-c), east (b-d).
				const hits: Point[] = [];
				if (a < level !== b < level) hits.push([x0 + cut(a, b) * cell, y0]);
				if (c < level !== d < level)
					hits.push([x0 + cut(c, d) * cell, y0 + cell]);
				if (a < level !== c < level) hits.push([x0, y0 + cut(a, c) * cell]);
				if (b < level !== d < level)
					hits.push([x0 + cell, y0 + cut(b, d) * cell]);
				const lines = out[k] as number[];
				// Two cuts make one segment; four (a saddle) make two, each joining neighbouring edges.
				for (let at = 0; at + 1 < hits.length; at += 2) {
					const p = hits[at] as Point;
					const q = hits[at + 1] as Point;
					lines.push(p[0], p[1], q[0], q[1]);
				}
			}
		}
	return out.map((lines) => Float64Array.from(lines));
}
