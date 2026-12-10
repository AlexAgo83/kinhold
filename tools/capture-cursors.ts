import { expect, type Locator, type Page } from "@playwright/test";
import { closeOnFight } from "./capture-fight";
import { stepRegionClock } from "./region-browser-settings";

type Spot = { x: number; y: number };

/**
 * Reads the cursor the browser shows at a point once the real pointer rests there, and draws that picture on
 * the page for the shot (screenshots leave the system cursor out). Fails unless it is the game's own cursor.
 */
async function cursorAt(page: Page, { x, y }: Spot, state: string) {
	await page.mouse.move(x - 6, y - 4, { steps: 3 });
	await page.mouse.move(x, y, { steps: 3 });
	// A second move: Babylon used to put its own cursor back on the next pointer move.
	await page.mouse.move(x + 1, y + 1);
	const seen = await page.evaluate(
		async ({ x, y }) => {
			await new Promise(requestAnimationFrame);
			const under = document.elementFromPoint(x, y);
			const css = under ? getComputedStyle(under).cursor : "";
			const picture = /url\("([^"]+)"\)\s+(\d+)\s+(\d+)/.exec(css);
			if (picture?.[1]) {
				const image = document.createElement("img");
				image.className = "kf-capture-cursor";
				image.src = picture[1];
				image.style.cssText = `position:fixed;left:${x + 1 - Number(picture[2])}px;top:${y + 1 - Number(picture[3])}px;width:32px;height:32px;z-index:99999;pointer-events:none`;
				document.body.append(image);
			}
			return {
				element: under?.className.toString() || under?.tagName || "",
				game: Boolean(picture),
				kind: document.querySelector("canvas")?.dataset.cursor,
			};
		},
		{ x: x + 1, y: y + 1 },
	);
	console.log(`cursor-${state}`, JSON.stringify(seen));
	expect(seen.game, `${state}: ${seen.element}`).toBe(true);
	return seen;
}

const unmark = (page: Page) =>
	page.evaluate(() => {
		for (const image of document.querySelectorAll(".kf-capture-cursor"))
			image.remove();
	});

/** The game cursor in every state, from real pointer moves: ground, ally, hostile, loot, a held button, the HUD. */
export async function cursorShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	const spots = () =>
		page.evaluate(() => {
			const canvas = document.querySelector("canvas");
			const player = JSON.parse(canvas?.dataset.player ?? "{}");
			const lead = player.marker as Spot;
			const onScreen = ({ x, y }: Spot) =>
				x > 40 && x < innerWidth - 40 && y > 100 && y < innerHeight - 160;
			const ally = (player.company as { marker: Spot & { visible: boolean } }[])
				.map(({ marker }) => marker)
				.find(
					(marker) =>
						marker.visible &&
						onScreen(marker) &&
						Math.hypot(marker.x - lead.x, marker.y - lead.y) > 30,
				);
			const hostile = document.querySelector<HTMLElement>(
				'.kf-float-bar[data-hostile="true"]:not([hidden])',
			);
			const loot = [
				...document.querySelectorAll<HTMLElement>(".kf-loot-marker"),
			]
				.map((marker) => marker.getBoundingClientRect())
				.find(
					(box) => box.width && box.top > 80 && box.bottom < innerHeight - 200,
				);
			const panel = document
				.querySelector(".kf-region-hint")
				?.getBoundingClientRect();
			return {
				ally,
				hostile: hostile
					? {
							x: Number.parseFloat(hostile.style.left),
							y: Number.parseFloat(hostile.style.top) + 28,
						}
					: undefined,
				loot: loot && {
					x: loot.x + loot.width / 2,
					y: loot.y + loot.height / 2,
				},
				hud: panel && {
					x: panel.x + panel.width / 2,
					y: panel.y + panel.height / 2,
				},
			};
		});
	const take = async (state: string, spot: Spot | undefined) => {
		if (!spot) return console.log(`cursor-${state} not on screen`);
		await cursorAt(page, spot, state);
		await shot(`cursor-${state}`);
		await unmark(page);
	};
	// Before the fight the company stands together in the open and the chest's marker shows: ally and loot.
	await stepRegionClock(page, 2000);
	const early = await spots();
	console.log(
		"cursor-spots",
		await canvas.evaluate((node) => node.dataset.player?.slice(0, 600)),
		await page.locator(".kf-loot-marker").count(),
	);
	await take("ally", early.ally);
	await take("loot", early.loot);
	await closeOnFight(page, canvas);
	const late = await spots();
	await take("hostile", late.hostile);
	await take("hud", late.hud);
	// Bare ground: the first of a few points away from the fight where the hover finds nothing.
	let ground = { x: 200, y: 420 };
	for (const spot of [
		{ x: 200, y: 420 },
		{ x: 1100, y: 420 },
		{ x: 300, y: 180 },
		{ x: 1000, y: 200 },
		{ x: 680, y: 520 },
	]) {
		await page.mouse.move(spot.x, spot.y, { steps: 2 });
		if ((await canvas.getAttribute("data-cursor")) === "move") {
			ground = spot;
			break;
		}
	}
	await take("move", ground);
	// A held button: the left press on the ground starts a box, the cursor stays the game's move arrow.
	await page.mouse.move(ground.x, ground.y);
	await page.mouse.down();
	await cursorAt(page, { x: ground.x + 40, y: ground.y + 30 }, "held");
	await shot("cursor-held");
	await unmark(page);
	await page.mouse.up();
	// The whole company sent to one point: a bubble at each member's end of the way, thin faint routes.
	await page.keyboard.press("Control+a");
	await page.mouse.click(ground.x + 60, ground.y - 160, { button: "right" });
	await page.waitForTimeout(400);
	await shot("orders-group");
}
