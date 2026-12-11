// Strokes for the world map: the rivers and the roads as soft, antialiased lines over the terrain pixels.

import type { MapWindow } from "./world-map-image";

export type Stroke = {
	colour: readonly number[];
	/** The width in pixels. */
	width: number;
	/** How much of the colour a full-coverage pixel takes, 0 to 1. */
	opacity: number;
	/** A dashed line: pixels drawn and pixels skipped along it. */
	dash?: { on: number; off: number };
};

/**
 * Draws segments (four numbers each: ax, ay, bx, by, in plan metres) onto north-up RGBA pixels of a window. Coverage
 * falls off over one pixel, so the lines are smooth at any scale.
 */
export function strokeSegments(
	pixels: Uint8ClampedArray,
	side: number,
	segments: Float64Array,
	window: MapWindow,
	stroke: Stroke,
) {
	const scale = side / window.extent;
	const half = stroke.width / 2;
	let along = 0;
	for (let at = 0; at + 3 < segments.length; at += 4) {
		const ax = ((segments[at] as number) - window.x) * scale;
		const ay =
			(window.y + window.extent - (segments[at + 1] as number)) * scale;
		const bx = ((segments[at + 2] as number) - window.x) * scale;
		const by =
			(window.y + window.extent - (segments[at + 3] as number)) * scale;
		const dx = bx - ax;
		const dy = by - ay;
		const length = Math.hypot(dx, dy);
		const reach = half + 1;
		const fromColumn = Math.max(0, Math.floor(Math.min(ax, bx) - reach));
		const toColumn = Math.min(side - 1, Math.ceil(Math.max(ax, bx) + reach));
		const fromLine = Math.max(0, Math.floor(Math.min(ay, by) - reach));
		const toLine = Math.min(side - 1, Math.ceil(Math.max(ay, by) + reach));
		if (fromColumn <= toColumn && fromLine <= toLine && length > 0)
			for (let line = fromLine; line <= toLine; line++)
				for (let column = fromColumn; column <= toColumn; column++) {
					const px = column + 0.5 - ax;
					const py = line + 0.5 - ay;
					const t = Math.min(
						1,
						Math.max(0, (px * dx + py * dy) / (length * length)),
					);
					const distance = Math.hypot(px - t * dx, py - t * dy);
					let cover = Math.min(1, Math.max(0, half + 0.5 - distance));
					if (cover <= 0) continue;
					if (stroke.dash) {
						const period = stroke.dash.on + stroke.dash.off;
						const phase = (along + t * length) % period;
						// The ends of a dash fade over a pixel as well.
						cover *= Math.min(
							1,
							Math.max(0, Math.min(phase, stroke.dash.on - phase) + 0.5),
						);
					}
					const offset = (line * side + column) * 4;
					const take = cover * stroke.opacity;
					for (let channel = 0; channel < 3; channel++) {
						const below = pixels[offset + channel] as number;
						pixels[offset + channel] =
							below + ((stroke.colour[channel] ?? 0) - below) * take;
					}
				}
		along += length;
	}
}
