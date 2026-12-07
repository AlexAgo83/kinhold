/** Measures, for the overlap captures, how deep the drawn fighters sink into each other. */
import type { Page } from "@playwright/test";

type Point = { x: number; y: number };

/** Drawn half-widths, in metres: a man's shoulders and arms, a wolf's body about its spine. */
const drawnMan = 0.3;
const drawnWolf = 0.18;
export type Drawn = Point & { snout?: Point; rump?: Point; state?: string };

/** The closest point to `point` on the segment from `a` to `b`. */
function nearest(point: Point, a: Point, b: Point): Point {
	const [dx, dy] = [b.x - a.x, b.y - a.y];
	const length = dx * dx + dy * dy;
	const t = length
		? Math.max(
				0,
				Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length),
			)
		: 0;
	return { x: a.x + dx * t, y: a.y + dy * t };
}

/** How deep two drawn bodies sink into each other, in metres, a wolf as its spine from haunches to snout. */
export function sink(first: Drawn, second: Drawn) {
	const spine = (body: Drawn): [Point, Point] =>
		body.snout && body.rump ? [body.rump, body.snout] : [body, body];
	const width = (body: Drawn) => (body.snout ? drawnWolf : drawnMan);
	const [a, b] = spine(first);
	const [c, d] = spine(second);
	let gap = Number.POSITIVE_INFINITY;
	for (const [point, from, to] of [
		[a, c, d],
		[b, c, d],
		[c, a, b],
		[d, a, b],
	] as const) {
		const on = nearest(point, from, to);
		gap = Math.min(gap, Math.hypot(point.x - on.x, point.y - on.y));
	}
	return Math.max(0, width(first) + width(second) - gap);
}

/** Prints a line over the scene, for the shots. */
export async function caption(page: Page, text: string) {
	await page.evaluate((line) => {
		const tag =
			document.getElementById("capture-caption") ??
			document.body.appendChild(
				Object.assign(document.createElement("div"), { id: "capture-caption" }),
			);
		tag.textContent = line;
		tag.setAttribute(
			"style",
			"position:fixed;left:50%;top:90px;transform:translateX(-50%);padding:4px 10px;background:#000c;color:#fff;font:600 18px sans-serif;z-index:99",
		);
	}, text);
}
