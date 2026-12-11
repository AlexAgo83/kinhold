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

/** The study spots of the biome light (seed 11), the same as the operator-approved mockups. */
const lightSpots = {
	thistlewake: { x: 10500, y: 2500 },
	ochre: { x: 2000, y: -7600 },
	lantern: { x: 1000, y: 8800 },
	saltmeadow: { x: 15200, y: -4200 },
} as const;

/**
 * The biome light at the hour the scenario set (noon, or 17 h for the dusk one): the company is loaded on
 * world seed 11 at each study spot in turn and the view is taken facing east once the plants are built.
 */
export async function biomeLightShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
	when: "noon" | "dusk",
) {
	await saveFromMenu(page);
	for (const [biome, spot] of Object.entries(lightSpots)) {
		await reloadAt(page, spot.x, { feet: true, north: spot.y, seed: 11 });
		await face();
		await expect
			.poll(
				async () => Number(await canvas.getAttribute("data-detail-tiles")),
				{ timeout: 120_000 },
			)
			.toBeGreaterThan(1);
		await page.waitForTimeout(10_000);
		const frames = await frameTimes(page);
		console.log(
			`CHECK biome-light ${biome} ${when} frame mean ${frames.mean.toFixed(1)} worst ${frames.worst.toFixed(1)}`,
		);
		await shot(`biome-light-${biome}-${when}`);
	}
}

/**
 * The evening in two biomes: the company is loaded at the Ochre Steps and Lanternfell study spots (seed 11)
 * at 16, 17, 18 and 19 h in turn, facing east, so the warm light, the sun disc and the floor of the ground
 * light can be judged hour by hour.
 */
export async function biomeEveningShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
) {
	await saveFromMenu(page);
	for (const biome of ["ochre", "lantern"] as const) {
		const spot = lightSpots[biome];
		for (const hour of [16, 17, 18, 19]) {
			await reloadAt(page, spot.x, {
				feet: true,
				north: spot.y,
				seed: 11,
				hour,
			});
			await face();
			await expect
				.poll(
					async () => Number(await canvas.getAttribute("data-detail-tiles")),
					{ timeout: 120_000 },
				)
				.toBeGreaterThan(1);
			await page.waitForTimeout(6_000);
			await shot(`biome-evening-${biome}-${hour}h`);
		}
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
