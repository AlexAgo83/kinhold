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

/** A new game on the low preset, in the French interface, ready to play. */
async function startGame(page: Page) {
	await installRegionClock(page, {
		companions: scenario === "pack" || scenario === "dogmenu",
	});
	await page.goto("/");
	await click(
		page,
		page.getByRole("button", { name: "Réglages", exact: true }),
	);
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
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
	// A hostile under the pointer: hold right on a dog and show the menu.
	dogmenu: async (page, canvas, shot) => {
		await stepRegionClock(page, 570_000);
		let target: Point | undefined;
		let resumed = false;
		for (let step = 0; step < 60 && !target; step++) {
			await stepRegionClock(page, 3000);
			const states = await read<string[]>(canvas, "data-pack");
			if (states.includes("chase") || states.includes("bite")) {
				// The fight paused the game on its own: play on until a dog stands in the open.
				if (!resumed) {
					await page.keyboard.press("Space");
					resumed = true;
				}
				const screens = await read<(Point | undefined)[]>(
					canvas,
					"data-dog-screens",
				);
				// A dog in the open, away from the panels at the edges of the screen.
				target = screens.find(
					(at): at is Point =>
						!!at && at.x > 300 && at.x < 1000 && at.y > 120 && at.y < 520,
				);
				console.log("SCREENS", JSON.stringify(screens));
			}
		}
		if (!target) throw new Error("The pack never came into view");
		// Hold the game still to aim, as a player pauses to give orders.
		await page.keyboard.press("Space");
		await page.keyboard.press("Digit1");
		await page.mouse.move(target.x, target.y);
		console.log("HOVER", await canvas.getAttribute("data-hover"));
		await shot("dog-hover");
		await page.mouse.down({ button: "right" });
		await page.waitForTimeout(900);
		await page.mouse.up({ button: "right" });
		console.log("DOGTARGET", JSON.stringify(target));
		console.log(
			"MENU",
			await page.locator(".kf-hud-context:not([hidden])").count(),
		);
		await shot("dog-menu");
		// A plain right click on the dog orders the chosen members at it.
		await page.keyboard.press("Escape");
		const before = (await read<{ marker: Point }>(canvas, "data-player"))
			.marker;
		await page.mouse.click(target.x, target.y, { button: "right" });
		await page.keyboard.press("Space");
		for (let step = 0; step < 6; step++) await stepRegionClock(page, 1000);
		const after = (await read<{ marker: Point }>(canvas, "data-player")).marker;
		console.log("MOVED", JSON.stringify({ before, after, target }));
		await shot("dog-attack");
	},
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
			reducedMotion: "reduce",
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
