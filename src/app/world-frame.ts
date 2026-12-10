// The frame drawn over the map of the World tab: the tile grid and the planning regions.
import { broad, regionSize, tileSize, toPixels, type View } from "./world-map";

/** A rectangle of the plan frame, in metres, as the canvas rectangle [x, y, width, height]. */
export function rectOf(
	view: View,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
) {
	const a = toPixels(view, x0, y1);
	const b = toPixels(view, x1, y0);
	return [a.px, a.py, b.px - a.px, b.py - a.py] as const;
}

export function drawFrame(
	context: CanvasRenderingContext2D,
	view: View,
	dusk: boolean,
	grid: boolean,
) {
	if (grid) {
		context.strokeStyle = dusk
			? "rgba(230,220,196,0.22)"
			: "rgba(58,47,32,0.25)";
		context.lineWidth = 1;
		context.beginPath();
		for (let x = broad.minX; x <= broad.maxX; x += tileSize) {
			const a = toPixels(view, x, broad.minY);
			const b = toPixels(view, x, broad.maxY);
			context.moveTo(a.px, a.py);
			context.lineTo(b.px, b.py);
		}
		for (let y = broad.minY; y <= broad.maxY; y += tileSize) {
			const a = toPixels(view, broad.minX, y);
			const b = toPixels(view, broad.maxX, y);
			context.moveTo(a.px, a.py);
			context.lineTo(b.px, b.py);
		}
		context.stroke();
	}
	// The regions of the generation note, always drawn: they are the planning frame.
	context.strokeStyle = dusk ? "rgba(230,220,196,0.6)" : "rgba(58,47,32,0.6)";
	context.lineWidth = 1.5;
	context.fillStyle = dusk ? "#e6dcc4" : "#3a2f20";
	context.font = "20px sans-serif";
	for (let column = 0; column < 4; column += 1)
		for (let line = 0; line < 4; line += 1) {
			const x0 = broad.minX + column * regionSize;
			const y1 = broad.maxY - line * regionSize;
			context.strokeRect(
				...rectOf(view, x0, y1 - regionSize, x0 + regionSize, y1),
			);
			if (view.scale < 0.2) {
				const corner = toPixels(view, x0, y1);
				context.fillText(
					`${"ABCD"[column]}${line + 1}`,
					corner.px + 8,
					corner.py + 24,
				);
			}
		}
}
