/** The creator's face settings at both ends of each slider, on both bodies, set with real mouse clicks. */
import { expect, type Locator, type Page } from "@playwright/test";

async function clickAt(page: Page, locator: Locator, ratio: number) {
	await locator.scrollIntoViewIfNeeded();
	const box = await locator.boundingBox();
	if (!box) throw new Error("Missing control bounds");
	// The thumb's half width keeps the ends a few pixels inside the track.
	await page.mouse.click(
		box.x + 8 + (box.width - 16) * ratio,
		box.y + box.height / 2,
	);
}

export async function faceShots(
	page: Page,
	shot: (name: string, clip?: Locator) => Promise<void>,
) {
	await page.goto("/?new=1");
	const canvas = page.locator("canvas[aria-label='Aperçu du personnage']");
	const creator = page.getByRole("main", { name: "Création du personnage" });
	await expect(canvas).toHaveAttribute("data-ready", "true", {
		timeout: 120_000,
	});
	await shot("face-creator");
	const rail = creator.getByRole("navigation", {
		name: "Familles de création",
	});
	const preview = creator.getByRole("group", {
		name: "Commandes de l’aperçu",
	});
	for (const body of ["Homme", "Femme"]) {
		await clickAt(
			page,
			rail.getByRole("button", { name: "Corps", exact: true }),
			0.5,
		);
		const silhouette = creator.getByRole("group", { name: "Silhouette" });
		if (!(await silhouette.textContent())?.includes(body))
			await clickAt(
				page,
				silhouette.getByRole("button", {
					name: "Valeur suivante pour Silhouette",
				}),
				0.5,
			);
		await expect(silhouette).toContainText(body);
		await expect(canvas).toHaveAttribute("data-ready", "true", {
			timeout: 120_000,
		});
		await clickAt(
			page,
			preview.getByRole("button", { name: "Visage", exact: true }),
			0.5,
		);
		await clickAt(
			page,
			rail.getByRole("button", { name: "Visage", exact: true }),
			0.5,
		);
		const sliders = creator
			.getByRole("region", { name: "Visage", exact: true })
			.getByRole("slider");
		// A new character starts on a random face: every setting back to the middle first.
		for (const slider of await sliders.all()) await clickAt(page, slider, 0.5);
		const prefix = `face-${body === "Homme" ? "man" : "woman"}`;
		await shot(`${prefix}-neutral`, canvas);
		for (const slider of await sliders.all()) {
			const key = (await slider.getAttribute("id"))?.replace("creator-", "");
			for (const [end, ratio] of [
				["min", 0],
				["max", 1],
			] as const) {
				await clickAt(page, slider, ratio);
				await expect(slider).toHaveValue(ratio ? "1" : "-1");
				await shot(`${prefix}-${key}-${end}`, canvas);
			}
			await clickAt(page, slider, 0.5);
		}
	}
	await shot("face-creator-face");
}
