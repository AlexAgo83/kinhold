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
		companions:
			scenario === "pack" ||
			scenario === "playthrough" ||
			scenario === "inspect",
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
	// A real run with real input: pick, order a move, save and load, pick again at once, then fight and look at the body.
	playthrough: async (page, canvas, shot) => {
		const lead = async () =>
			(await read<{ marker: Point }>(canvas, "data-player")).marker;
		const chip = page.locator(".kf-base-chip").first();
		let at = await lead();
		await page.mouse.click(at.x, at.y);
		await expect(chip).toHaveAttribute("aria-pressed", "true");
		await shot("walk-1-selected");
		await page.mouse.click(at.x + 80, at.y + 30, { button: "right" });
		await stepRegionClock(page, 4000);
		await shot("walk-2-moving");
		await page.keyboard.press("Space");
		await page.getByRole("button", { name: /^Menu/ }).click();
		const pause = page.locator(".kf-pause[open]");
		await pause
			.getByRole("button", { name: "Sauvegarder", exact: true })
			.click();
		await shot("save-1-saved");
		await page.keyboard.press("Escape");
		await expect(pause).toBeHidden();
		await page.keyboard.press("Escape");
		await page.getByRole("button", { name: "Quitter vers l’accueil" }).click();
		const discard = page.getByRole("button", {
			name: "Quitter sans sauvegarder",
		});
		if (await discard.isVisible()) await discard.click();
		await page.reload();
		await page.getByRole("button", { name: /^Charger une partie/ }).click();
		const saves = page.getByRole("dialog", { name: "Charger une partie" });
		await saves.getByRole("link").first().click();
		await saves.getByRole("link", { name: "Charger", exact: true }).click();
		await page
			.locator(".kf-base-canvas[data-ready=true]")
			.waitFor({ timeout: 90_000 });
		await page.waitForTimeout(4000);
		// A loaded game must pick at once, without moving first.
		at = await lead();
		await page.mouse.click(at.x, at.y);
		await expect(chip).toHaveAttribute("aria-pressed", "true");
		await shot("load-1-picked-at-once");
		await page.keyboard.press("Space");
		for (let step = 0; step < 80; step++) {
			await stepRegionClock(page, 3000);
			const dogs = await read<string[]>(canvas, "data-pack");
			if (dogs.some((state) => state === "chase" || state === "bite")) break;
		}
		await shot("fight-1-first-sight");
		await page.keyboard.press("Space");
		for (let step = 0; step < 30; step++) {
			await stepRegionClock(page, 2500);
			const dogs = await read<string[]>(canvas, "data-pack");
			if (step === 2) await shot("fight-2-blows");
			if (dogs.some((state) => state === "dead")) break;
		}
		await shot("fight-3-after");
		const loot = await read<(Point & { id: string; kind?: string })[]>(
			canvas,
			"data-loot",
		);
		const body = loot.find(
			({ id }) =>
				id.startsWith("carcass") || id.includes("dog") || id.includes("body"),
		);
		await page.screenshot({ path: join(folder, "loot-ids.png") });
		if (body) {
			await page.mouse.move(body.x, body.y);
			await shot("loot-1-hover-body");
			await page.mouse.click(body.x, body.y);
			await shot("loot-2-opened");
		}
		console.error(
			`PLAYTHROUGH loot ids: ${loot.map(({ id }) => id).join(", ")}`,
		);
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
