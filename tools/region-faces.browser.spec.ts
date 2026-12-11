import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import { installRegionClock, setLowQuality } from "./region-browser-settings";
import { colourCount } from "./region-pixels";

// One cold region entry with the still portraits on: the faces and the sheet figure must really be drawn.
test.describe.configure({ timeout: 420_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({
	locale: "fr-CA",
	viewport: { width: 1366, height: 768 },
	reducedMotion: "reduce",
});

async function click(page: Page, locator: Locator) {
	const bounds = await locator.boundingBox();
	if (!bounds) throw new Error("Missing control bounds");
	await page.mouse.click(
		bounds.x + bounds.width / 2,
		bounds.y + bounds.height / 2,
	);
}

async function start(page: Page) {
	await installRegionClock(page, { portraits: true });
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
	const name = page.getByRole("textbox", { name: "Nom", exact: true });
	await expect(name).toBeFocused();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText("Maëlle");
	await expect(page.locator(".kf-loading")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	await expect(page.locator(".kf-base-canvas[data-ready=true]")).toBeFocused();
}

test("draws the faces and the sheet figure, and keeps the bottom band apart at every supported width and scale", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await start(page);
	const card = page.locator("button.kf-base-chip");
	const stances = page.getByRole("toolbar", { name: "Allure" });
	const company = page.getByRole("group", { name: /^Compagnie/ });
	const journal = page.locator(".kf-hud-journal");
	// A flat frame or an initial on a neutral ground shows a handful of colours; a drawn face or figure shows many.
	const face = page.locator("button.kf-base-chip img.kf-base-face__image");
	await expect.poll(() => face.isVisible(), { timeout: 90_000 }).toBe(true);
	expect(await colourCount(face)).toBeGreaterThan(40);
	const tile = page
		.getByRole("group", { name: /^Compagnie/ })
		.getByRole("button", { name: "Maëlle" })
		.locator("img");
	expect(await colourCount(tile)).toBeGreaterThan(40);
	await page.keyboard.press("i");
	const sheet = page.getByRole("dialog", {
		name: "Fiche de personnage et inventaire",
	});
	await expect(sheet).toBeVisible();
	const stage = sheet.locator(".kf-sheet-stage__view");
	await expect
		.poll(() => stage.getAttribute("data-turn"), { timeout: 90_000 })
		.toMatch(/\d/);
	await expect
		.poll(() => colourCount(stage), { timeout: 90_000 })
		.toBeGreaterThan(200);
	await page.keyboard.press("Escape");
	await expect(sheet).toBeHidden();

	await test.step("the bottom band never overlaps at the supported widths and UI scales", async () => {
		for (const scale of ["1", "1.5"]) {
			// The same property the settings write for the 100 % and 150 % interface scale.
			await page.evaluate(
				(value) =>
					document.documentElement.style.setProperty("--ford-scale", value),
				scale,
			);
			for (const width of [1280, 1366, 1440, 1920]) {
				await page.setViewportSize({
					width,
					height: Math.round(width * 0.5625),
				});
				await expect(card).toBeVisible();
				const boxes = await Promise.all(
					[card, stances, company, journal].map((band) => band.boundingBox()),
				);
				for (const [index, a] of boxes.entries()) {
					if (!a) throw new Error(`Missing band ${index} at ${width}`);
					for (const b of boxes.slice(index + 1)) {
						if (!b) throw new Error(`Missing band at ${width}`);
						const apart =
							a.x + a.width <= b.x + 0.5 ||
							b.x + b.width <= a.x + 0.5 ||
							a.y + a.height <= b.y + 0.5 ||
							b.y + b.height <= a.y + 0.5;
						expect(
							apart,
							`bands overlap at ${width} px, scale ${scale}: ${JSON.stringify(boxes)}`,
						).toBe(true);
					}
				}
			}
		}
	});
	expect(errors).toEqual([]);
});
