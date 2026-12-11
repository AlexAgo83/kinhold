/**
 * Captures of the biome plants: one biome seen from inside, in game, and one plant model opened in the Studio.
 */
import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";
import { biomeStarts } from "./capture-biome-walk";
import { frameTimes, reloadAt, saveFromMenu } from "./capture-generated-tile";
import { click } from "./capture-helmet";

const french = JSON.parse(
	readFileSync(new URL("../src/ui/catalogs/fr.json", import.meta.url), "utf8"),
) as Record<string, string>;

/**
 * The company is saved and loaded again deep inside a biome (the start of its biome walk), and the view is
 * taken facing east, then a third of a turn either way, once the plants have been built.
 */
export async function biomeLookShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
	which: string | undefined,
) {
	const biome = (which ?? "lantern") as keyof typeof biomeStarts;
	const start = biomeStarts[biome];
	if (!start) throw new Error(`Unknown biome ${which}`);
	await saveFromMenu(page);
	await reloadAt(page, start.x, { feet: true, north: start.y });
	await face();
	await expect
		.poll(async () => Number(await canvas.getAttribute("data-detail-tiles")), {
			timeout: 120_000,
		})
		.toBeGreaterThan(1);
	// The plants are built a few at a time after the ground: give the last of them time to appear.
	await page.waitForTimeout(10_000);
	const frames = await frameTimes(page);
	console.log(
		`CHECK biome-look ${biome} frame mean ${frames.mean.toFixed(1)} worst ${frames.worst.toFixed(1)}`,
	);
	await shot(`biome-look-${biome}-east`);
	const { width, height } = { width: 1366, height: 768 };
	for (const [side, pixels] of [
		["left", -260],
		["right", 520],
	] as const) {
		await page.mouse.move(width / 2, height - 180);
		await page.mouse.down({ button: "middle" });
		for (let step = 1; step <= 10; step++)
			await page.mouse.move(width / 2 + (pixels * step) / 10, height - 180);
		await page.mouse.up({ button: "middle" });
		await page.mouse.move(683, 120);
		await page.waitForTimeout(4000);
		await shot(`biome-look-${biome}-${side}`);
	}
}

/** Opens one flora model of the Studio by its French name, with real clicks, and shoots the viewer. */
export async function floraStudioShots(
	page: Page,
	shot: (name: string, clip?: Locator) => Promise<void>,
	id: string | undefined,
) {
	const name = french[`model_${id}`];
	if (!name) throw new Error(`No French name for model ${id}`);
	await page.goto("/?viewer=1&lang=fr");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	const rail = page.getByRole("navigation", { name: "Catégories de modèles" });
	await click(page, rail.getByRole("button", { name: "Flore" }));
	await click(
		page,
		page
			.locator(".kf-models__rows")
			.getByRole("button", { name: new RegExp(`^${name}\\b`) }),
	);
	await expect(canvas).toHaveAttribute("data-model", id ?? "", {
		timeout: 120_000,
	});
	await page.waitForTimeout(3000);
	await shot(`flora-studio-${id}`);
}
