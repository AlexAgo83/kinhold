import type { Point } from "./world-plan";

/** Metres between the samples at which a stretch of road is tested for water. */
const sampling = 200;

/**
 * The runs of a road that stand on land: where the line meets water it ends exactly at the shore (found by
 * bisection), and where it comes ashore again a new run begins there. A road that ends at the sea is a landing,
 * not a bridge. Points on land are kept as they are, so a road that never meets water is returned unchanged.
 */
export function cutAtCoast(
	points: readonly Point[],
	wet: (x: number, y: number) => boolean,
): Point[][] {
	const runs: Point[][] = [];
	let run: Point[] | undefined;
	const at = (a: Point, b: Point, t: number): Point => [
		a[0] + (b[0] - a[0]) * t,
		a[1] + (b[1] - a[1]) * t,
	];
	const isWet = (a: Point, b: Point, t: number) => {
		const [x, y] = at(a, b, t);
		return wet(x, y);
	};
	/** The shore between two samples that disagree, to about a centimetre. */
	const shore = (a: Point, b: Point, from: number, to: number): Point => {
		let low = from;
		let high = to;
		const lowWet = isWet(a, b, low);
		for (let step = 0; step < 14; step++) {
			const middle = (low + high) / 2;
			if (isWet(a, b, middle) === lowWet) low = middle;
			else high = middle;
		}
		return at(a, b, (low + high) / 2);
	};
	const first = points[0];
	if (first && !wet(first[0], first[1])) run = [first];
	for (let k = 1; k < points.length; k++) {
		const a = points[k - 1] as Point;
		const b = points[k] as Point;
		const samples = Math.max(
			1,
			Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / sampling),
		);
		let previous = 0;
		let previousWet = wet(a[0], a[1]);
		for (let sample = 1; sample <= samples; sample++) {
			const t = sample / samples;
			const nowWet = isWet(a, b, t);
			if (nowWet !== previousWet) {
				const edge = shore(a, b, previous, t);
				if (nowWet) {
					run?.push(edge);
					if (run && run.length > 1) runs.push(run);
					run = undefined;
				} else run = [edge];
			}
			previous = t;
			previousWet = nowWet;
		}
		if (!previousWet) run?.push(b);
	}
	if (run && run.length > 1) runs.push(run);
	return runs;
}
