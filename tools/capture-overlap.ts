/** For the fight captures: measures how deep the drawn fighters sink into each other. */
import type { Locator, Page } from "@playwright/test";
import { stepRegionClock } from "./region-browser-settings";

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

/** Drawn half-widths, in metres: a man's shoulders and arms, a wolf's body about its spine. */
const drawnMan = 0.3;
const drawnWolf = 0.18;
type Drawn = Point & { snout?: Point; rump?: Point; state?: string };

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
function sink(first: Drawn, second: Drawn) {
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

/** Brightens the fight and takes eight shots half a game second apart, each printed with the deepest overlap. */
export async function overlapShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await page.addStyleTag({ content: "canvas { filter: brightness(2.4) }" });
	let worst = 0;
	for (let frame = 1; frame <= 8; frame++) {
		await stepRegionClock(page, 500);
		const hostiles = (await read<Drawn[]>(canvas, "data-pack-bodies")).filter(
			({ state }) => state === "bite" || state === "chase",
		);
		// The members as drawn; a build without that list has them where the simulation keeps them.
		const crowd =
			(await read<Point[] | null>(canvas, "data-crowd")) ??
			(
				await read<{ company: { position: Point }[] }>(canvas, "data-player")
			).company.map(({ position }) => position);
		const bodies: Drawn[] = [...hostiles, ...crowd];
		let most = 0;
		let pair = "";
		let detail = "";
		const kind = (body: Drawn, index: number) =>
			index >= hostiles.length ? "member" : body.snout ? "wolf" : "raider";
		for (const [index, body] of bodies.entries())
			for (const [later, other] of bodies.slice(index + 1).entries()) {
				const depth = sink(body, other);
				if (depth <= most) continue;
				most = depth;
				pair = `${kind(body, index)}-${kind(other, index + 1 + later)}`;
				detail = JSON.stringify([body, other]);
			}
		worst = Math.max(worst, most);
		const line = `overlap ${most.toFixed(2)} m ${pair}, worst so far ${worst.toFixed(2)} m`;
		console.log(`overlap-${frame}`, line, detail);
		await caption(page, line);
		await shot(`overlap-${frame}`);
	}
}
