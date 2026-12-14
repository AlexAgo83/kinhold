// Keeps the biome names of the map from landing on one another: a deterministic pass over the labels in priority order.

export type Box = { x: number; y: number; w: number; h: number };

/** A biome name by its centre, as the map draws it: spaced capitals of `21 * scale` px. */
export type FitLabel = { px: number; py: number; text: string };

/** The box a spaced-capitals biome name covers, from its letter count (the capitals run about 0.66 em plus the gap). */
export function biomeBox(label: FitLabel, scale: number): Box {
	const size = 21 * scale;
	const w = [...label.text].length * size * (0.66 + 0.34) - size * 0.34;
	const h = size * 1.2;
	return { x: label.px - w / 2, y: label.py - h / 2, w, h };
}

/** The box a place's ring and name cover: the ring at its point, the name to its right. */
export function placeBox(label: FitLabel): Box {
	const w = 9 + [...label.text].length * 15 * 0.5;
	return { x: label.px - 5, y: label.py - 9, w, h: 18 };
}

/** Whether two boxes share any ground; `gap` pads each one. */
export function boxesOverlap(a: Box, b: Box, gap = 0): boolean {
	return (
		a.x < b.x + b.w + gap &&
		b.x < a.x + a.w + gap &&
		a.y < b.y + b.h + gap &&
		b.y < a.y + a.h + gap
	);
}

function clampInto(box: Box, side: number, margin: number): Box {
	const x = Math.min(Math.max(box.x, margin), side - margin - box.w);
	const y = Math.min(Math.max(box.y, margin), side - margin - box.h);
	return { ...box, x, y };
}

/** Grid shifts in steps, nearest first, ties broken top to bottom then left to right. */
const shifts: [number, number][] = [];
for (let i = -40; i <= 40; i++)
	for (let j = -40; j <= 40; j++) shifts.push([i, j]);
shifts.sort(
	(a, b) =>
		Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) ||
		a[1] - b[1] ||
		a[0] - b[0],
);

/**
 * Places the labels in the given order: the first keeps its spot (pulled inside the frame), each later one takes the
 * free spot nearest its own, searched on a grid of shifts by growing distance. If none is free it stays clamped.
 * Returns the new centres, in the same order.
 */
export function fitBiomeLabels(
	labels: readonly FitLabel[],
	side: number,
	scale = side / 1024,
	obstacles: readonly Box[] = [],
): { px: number; py: number }[] {
	const margin = 6 * scale;
	const gap = 6 * scale;
	const placed: Box[] = [...obstacles];
	const out: { px: number; py: number }[] = [];
	for (const label of labels) {
		const home = biomeBox(label, scale);
		const step = home.h / 2;
		let chosen = clampInto(home, side, margin);
		for (const [i, j] of shifts) {
			const [dx, dy] = [i * step, j * step];
			const box = clampInto(
				{ ...home, x: home.x + dx, y: home.y + dy },
				side,
				margin,
			);
			if (!placed.some((other) => boxesOverlap(box, other, gap))) {
				chosen = box;
				break;
			}
		}
		placed.push(chosen);
		out.push({ px: chosen.x + chosen.w / 2, py: chosen.y + chosen.h / 2 });
	}
	return out;
}
