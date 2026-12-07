import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";

// Real-build captures for a pull request: run through `tools/capture.sh`, never part of CI.
const scenario = process.env.KINFALL_CAPTURE;
const folder = process.env.KINFALL_CAPTURE_DIR ?? "captures";
test.skip(!scenario, "Set KINFALL_CAPTURE to a scenario name");
test.describe.configure({ timeout: 240_000 });
const expect = assertion.configure({ timeout: 0 });

async function click(page: Page, locator: Locator) {
	const bounds = await locator.boundingBox();
	if (!bounds) throw new Error("Missing control bounds");
	await page.mouse.click(
		bounds.x + bounds.width / 2,
		bounds.y + bounds.height / 2,
	);
}

/** The wind scenarios show motion, so they keep it on; `wind` runs on the medium preset. */
const moving = scenario === "wind" || scenario === "wind-low";

/** A new game on the low preset (medium for `wind`), in the French interface, ready to play. */
async function startGame(page: Page) {
	await installRegionClock(page, {
		companions: scenario === "pack" || scenario === "inspect",
	});
	await page.goto("/");
	await click(
		page,
		page.getByRole("button", { name: "Réglages", exact: true }),
	);
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	// The default preset did not enter the region on the worker: `wind` shows the medium preset, half the particle pools.
	if (scenario === "wind")
		await settings
			.getByRole("button", { name: "Valeur suivante pour Qualité" })
			.click();
	await click(
		page,
		settings.getByRole("button", { name: "Fermer", exact: true }),
	);
	await click(
		page,
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	);
	await expect(page.locator(".kf-loading")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	await stepRegionClock(page, 3000);
	// Streaming finishes a moment after the first frame.
	await page.waitForTimeout(4000);
	return canvas;
}

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

/** Two shots three game minutes apart: the plants sway, gusts cross the grass and the particles drift. */
async function wind(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	page.on("console", (message) => {
		if (message.type() === "error") console.log("console", message.text());
	});
	// The swaying plants grow by the ford: steer the view there with the arrows.
	for (let step = 0; step < 80; step++) {
		const { ford } = await read<{ ford: Point }>(canvas, "data-player");
		const [dx, dy] = [ford.x - 683, ford.y - 384];
		if (Math.abs(dx) < 120 && Math.abs(dy) < 120) break;
		const key =
			Math.abs(dx) > Math.abs(dy)
				? dx > 0
					? "ArrowRight"
					: "ArrowLeft"
				: dy > 0
					? "ArrowDown"
					: "ArrowUp";
		await page.keyboard.down(key);
		await page.waitForTimeout(250);
		await page.keyboard.up(key);
	}
	console.log(
		"ford",
		(await read<{ ford: Point }>(canvas, "data-player")).ford,
	);
	// Close to the ground, where the grass and the particles can be seen moving.
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, -900);
	// The raiders seen on arrival pause the game: play on, or the plants hold still.
	await page.keyboard.press("Space");
	await stepRegionClock(page, 1000);
	await shot(`${scenario}-1`);
	await stepRegionClock(page, 3000);
	await shot(`${scenario}-2`);
}

// Each scenario takes the shots it wants; add one here for a new change.
const scenarios: Record<
	string,
	(
		page: Page,
		canvas: Locator,
		shot: (name: string) => Promise<void>,
	) => Promise<void>
> = {
	start: async (_page, _canvas, shot) => shot("start"),
	// The ground patches, on a wide and a phone screen.
	ground: async (page, _canvas, shot) => {
		await shot("ground-1366");
		await page.setViewportSize({ width: 375, height: 812 });
		await stepRegionClock(page, 3000);
		await shot("ground-375");
	},
	// Dusk, with the pack on the company: wait until most dogs are biting, then take the shot.
	pack: async (page, canvas, shot) => {
		await stepRegionClock(page, 570_000);
		for (let step = 0; step < 60; step++) {
			await stepRegionClock(page, 3000);
			const dogs = await read<string[]>(canvas, "data-pack");
			if (dogs.filter((state) => state === "bite").length >= 2) break;
		}
		for (let step = 0; step < 4; step++) await stepRegionClock(page, 3000);
		await shot("pack-fight");
	},
	// The pack on the company again: hover a hostile, then click it to read its sheet.
	inspect: async (page, canvas, shot) => {
		await stepRegionClock(page, 570_000);
		for (let step = 0; step < 60; step++) {
			await stepRegionClock(page, 3000);
			const dogs = await read<string[]>(canvas, "data-pack");
			if (dogs.some((state) => state === "chase" || state === "bite")) break;
		}
		// A hostile's bar floats over its head: the body is just below it.
		const bar = page.locator(".kf-float-bar[data-hostile=true]").first();
		const box = await bar.boundingBox();
		if (!box) throw new Error("No hostile on screen");
		let target: Point | undefined;
		for (const drop of [20, 30, 40, 50, 60]) {
			const point = { x: box.x + box.width / 2, y: box.y + drop };
			await page.mouse.move(point.x, point.y);
			if ((await canvas.getAttribute("data-hover"))?.startsWith("dog-")) {
				target = point;
				break;
			}
		}
		if (!target) throw new Error("The pointer never rested on a hostile");
		await shot("inspect-hover");
		await page.mouse.click(target.x, target.y);
		await expect(canvas).toHaveAttribute("data-inspected", /\d+/);
		await expect(page.locator(".kf-hostile-card")).toBeVisible();
		await shot("inspect-selected");
		await page.keyboard.press("Escape");
		await expect(page.locator(".kf-hostile-card")).toBeHidden();
	},
	wind: (page, canvas, shot) => wind(page, canvas, shot),
	"wind-low": (page, canvas, shot) => wind(page, canvas, shot),
	hover: async (page, canvas, shot) => {
		const loot = await read<(Point & { id: string })[]>(canvas, "data-loot");
		const bag = loot.find(({ id }) => id === "abandoned-bag");
		if (!bag) throw new Error("Missing the abandoned bag");
		await page.mouse.move(bag.x, bag.y);
		await shot("hover-loot");
		const lead = (await read<{ marker: Point }>(canvas, "data-player")).marker;
		await page.mouse.move(lead.x, lead.y);
		await shot("hover-member");
	},
};

for (const theme of ["light", "dark"] as const) {
	test(`${scenario ?? "capture"} in the ${theme} theme`, async ({
		browser,
	}) => {
		const run = scenarios[scenario ?? ""];
		if (!run)
			throw new Error(
				`Unknown scenario ${scenario}; known: ${Object.keys(scenarios).join(", ")}`,
			);
		const context = await browser.newContext({
			colorScheme: theme,
			locale: "fr-CA",
			viewport: { width: 1366, height: 768 },
			reducedMotion: moving ? "no-preference" : "reduce",
		});
		const page = await context.newPage();
		mkdirSync(folder, { recursive: true });
		const canvas = await startGame(page);
		await run(page, canvas, async (name) => {
			await page.waitForTimeout(800);
			await page.screenshot({ path: join(folder, `${name}-${theme}.png`) });
		});
		await context.close();
	});
}
