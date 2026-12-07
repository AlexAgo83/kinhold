/** For the picking captures: finds what the pointer picks over the night fight, and shoots head, belly and legs. */
import type { Locator, Page } from "@playwright/test";
import { caption } from "./capture-overlap";

type Point = { x: number; y: number };
type Clip = Point & { width: number; height: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

/** Median rAF interval over `frames` frames, in milliseconds. */
const frameTime = (page: Page, frames: number) =>
	page.evaluate(
		(count) =>
			new Promise<number>((done) => {
				const times: number[] = [];
				let last = 0;
				const step = (now: number) => {
					if (last) times.push(now - last);
					last = now;
					if (times.length < count) requestAnimationFrame(step);
					else done(times.sort((a, b) => a - b)[times.length >> 1] ?? 0);
				};
				requestAnimationFrame(step);
			}),
		frames,
	);

/**
 * Sweeps the pointer over the middle of the screen and keeps where each body picks; then, for a member, a
 * raider and a wolf, rests it on the head, the belly and the legs, a shot each, and closes on the wolf's outline.
 */
export async function pickShots(
	page: Page,
	canvas: Locator,
	shot: (name: string, clip?: Clip) => Promise<void>,
) {
	// No brightening filter: it would wash the outline colours out.
	// The sweep sends pointer moves inside the page, thousands in one go; the shots below use the real mouse.
	const swept = await canvas.evaluate((element: HTMLCanvasElement) => {
		const bounds = element.getBoundingClientRect();
		const found: [string, number, number][] = [];
		for (let y = 150; y <= 740; y += 10)
			for (let x = 383; x <= 983; x += 10) {
				// Where the interface lies over the canvas, the real pointer never reaches it.
				if (
					document.elementFromPoint(bounds.left + x, bounds.top + y) !== element
				)
					continue;
				element.dispatchEvent(
					new PointerEvent("pointermove", {
						clientX: bounds.left + x,
						clientY: bounds.top + y,
						bubbles: true,
					}),
				);
				const key = element.dataset.hover;
				if (key?.startsWith("dog-") || key?.startsWith("member-"))
					found.push([key, x, y]);
			}
		return found;
	});
	const hits = new Map<string, Point[]>();
	for (const [key, x, y] of swept)
		hits.set(key, [...(hits.get(key) ?? []), { x, y }]);
	const drawn = await read<{ snout?: Point }[]>(canvas, "data-pack-bodies");
	const kind = (key: string) =>
		key.startsWith("member-")
			? "member"
			: drawn[Number(key.slice(4))]?.snout
				? "wolf"
				: "raider";
	let wolfBelly: Point | undefined;
	for (const wanted of ["member", "raider", "wolf"]) {
		// The body of that kind the sweep found most of: its middle column, from the top of the head down.
		const [key, points] =
			[...hits]
				.filter(([key]) => kind(key) === wanted)
				.sort((a, b) => b[1].length - a[1].length)[0] ?? [];
		if (!key || !points) {
			console.log("pick", wanted, "none on screen");
			continue;
		}
		const xs = points.map(({ x }) => x).sort((a, b) => a - b);
		const column = xs[xs.length >> 1] ?? 0;
		const ys = points.filter(({ x }) => x === column).map(({ y }) => y);
		const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
		console.log(
			"pick",
			wanted,
			key,
			JSON.stringify({ column, top, bottom, points: points.length }),
		);
		for (const [part, share] of [
			["head", 0.08],
			["belly", 0.5],
			["legs", 0.92],
		] as const) {
			const at = { x: column, y: Math.round(top + (bottom - top) * share) };
			await page.mouse.move(at.x, at.y);
			const hover = await canvas.getAttribute("data-hover");
			await caption(page, `${wanted} ${part}: hover ${hover ?? "none"}`);
			console.log("pick", wanted, part, JSON.stringify(at), hover);
			await shot(`pick-${wanted}-${part}`);
			if (wanted === "wolf" && part === "belly") wolfBelly = at;
		}
	}
	await caption(page, "");
	if (!wolfBelly) return;
	await page.mouse.move(wolfBelly.x, wolfBelly.y);
	const lit = await frameTime(page, 180);
	await page.mouse.move(5, 5);
	const plain = await frameTime(page, 180);
	console.log("outline cost", JSON.stringify({ plain, lit }));
	await page.mouse.move(wolfBelly.x, wolfBelly.y);
	await shot("pick-wolf-outline", {
		x: Math.max(0, wolfBelly.x - 160),
		y: Math.max(0, wolfBelly.y - 120),
		width: 320,
		height: 240,
	});
}
