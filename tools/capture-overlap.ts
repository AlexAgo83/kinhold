/** For the fight captures: closes on the night fight, and measures how deep the drawn fighters sink into each other. */
import type { Locator, Page } from "@playwright/test";
import { stepRegionClock } from "./region-browser-settings";

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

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

/** Brings the lead to the middle of the screen with the arrow keys, each press `hold` milliseconds long. */
async function centre(page: Page, canvas: Locator, hold: number) {
	for (let step = 0; step < 60; step++) {
		const lead = (await read<{ marker: Point }>(canvas, "data-player")).marker;
		const [dx, dy] = [lead.x - 683, lead.y - 430];
		if (Math.abs(dx) < 60 && Math.abs(dy) < 60) break;
		const key =
			Math.abs(dx) > Math.abs(dy)
				? dx > 0
					? "ArrowRight"
					: "ArrowLeft"
				: dy > 0
					? "ArrowDown"
					: "ArrowUp";
		await page.keyboard.down(key);
		await page.waitForTimeout(hold);
		await page.keyboard.up(key);
	}
}

/** Waits for the pack's night attack until two dogs bite, centres the lead, zooms to about 5 m and centres again. */
export async function closeOnFight(page: Page, canvas: Locator) {
	await stepRegionClock(page, 570_000);
	for (let step = 0; step < 60; step++) {
		await stepRegionClock(page, 3000);
		const dogs = await read<string[]>(canvas, "data-pack");
		if (dogs.filter((state) => state === "bite").length >= 2) break;
	}
	await stepRegionClock(page, 3000);
	await centre(page, canvas, 120);
	await page.mouse.move(683, 430);
	await page.mouse.wheel(0, -1000);
	await page.waitForTimeout(1500);
	// The zoom moves the view: centre the lead again after it.
	await centre(page, canvas, 40);
	await page.mouse.move(683, 120);
	console.log(
		"camera",
		JSON.stringify(await read<unknown>(canvas, "data-camera")),
	);
}
