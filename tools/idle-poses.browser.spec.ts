import { expect, type Page, test } from "@playwright/test";

test.use({ locale: "fr-CA" });

const poses = [
	["Idle", "Debout"],
	["FoldArms", "Bras croisés"],
	["Talk", "En pleine discussion"],
	["HoldLantern", "Lanterne à la main"],
	["Drink", "En train de boire"],
	["Crouch", "Accroupi"],
	["ShakeHead", "Secouant la tête"],
	["Nod", "Hochant la tête"],
] as const;

// Exercise the real low preset so SwiftShader has headroom for the creator's animated preview.
async function openCreator(page: Page) {
	// Keep the animated preview small enough for software WebGL to process real input.
	await page.setViewportSize({ width: 375, height: 640 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	const quality = settings.getByRole("group", { name: "Qualité", exact: true });
	const previousQuality = quality.getByRole("button", {
		name: "Valeur précédente pour Qualité",
	});
	await previousQuality.click();
	await previousQuality.click();
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page
		.getByRole("link", { name: "Nouvelle partie", exact: true })
		.click();
}

test("cycles the standing poses in the character creator", async ({ page }) => {
	// Allow the real input sequence and both captures to finish on software CI.
	test.setTimeout(360_000);
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await openCreator(page);
	const preview = page.getByLabel("Aperçu du personnage");
	await expect(preview).toHaveAttribute("data-ready", "true", {
		timeout: 60_000,
	});
	const pose = page.getByRole("group", { name: "Pose au repos" });
	const name = pose.locator(".kf-stepper__value");
	await expect(name).toHaveText("Debout");
	await expect(preview).toHaveAttribute("data-clip", "Idle");
	const next = pose.getByRole("button", { name: "Pose suivante" });
	// The figure moves to the new pose: one capture before and after the first click.
	const before = await preview.screenshot();
	await next.click();
	await expect(name).toHaveText("Bras croisés");
	await expect(preview).toHaveAttribute("data-clip", "FoldArms");
	expect((await preview.screenshot()).equals(before)).toBe(false);
	// Forward with the mouse through the other poses and back to the first.
	for (const [clip, label] of [...poses.slice(2), poses[0]]) {
		await next.click();
		await expect(name).toHaveText(label);
		await expect(preview).toHaveAttribute("data-clip", clip);
	}
	// The separate movement preview does not save a locomotion clip as a rest pose.
	const movement = page.getByRole("group", { name: "Mouvement dans l’aperçu" });
	const nextMovement = movement.getByRole("button", {
		name: /^Valeur suivante/,
	});
	for (const clip of ["Walk", "Run", "Idle"]) {
		await nextMovement.click();
		await expect(preview).toHaveAttribute("data-clip", clip);
	}
	// Back with the keyboard: the left arrow from the stepper wraps to the last pose.
	await next.focus();
	await page.keyboard.press("ArrowLeft");
	await expect(name).toHaveText("Hochant la tête");
	await page.keyboard.press("ArrowLeft");
	await expect(name).toHaveText("Secouant la tête");
	await expect(preview).toHaveAttribute("data-clip", "ShakeHead");
	// The arrows still move a slider without changing the pose.
	await page.getByRole("slider", { name: "Taille" }).press("ArrowRight");
	await expect(name).toHaveText("Secouant la tête");
	expect(errors).toEqual([]);
});

test("starts the game with the chosen standing pose", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await openCreator(page);
	await expect(page.getByLabel("Aperçu du personnage")).toHaveAttribute(
		"data-ready",
		"true",
		{ timeout: 60_000 },
	);
	const pose = page.getByRole("group", { name: "Pose au repos" });
	await pose.getByRole("button", { name: "Pose précédente" }).click();
	await pose.getByRole("button", { name: "Pose précédente" }).click();
	await expect(pose.locator(".kf-stepper__value")).toHaveText(
		"Secouant la tête",
	);
	await page.getByRole("textbox", { name: "Nom", exact: true }).fill("Avel");
	await page.getByRole("button", { name: "Commencer la partie" }).click();
	await expect(page).toHaveURL(/\?region=1$/);
	expect(
		await page.evaluate(
			() => JSON.parse(localStorage.getItem("kinfall.character") ?? "{}").idle,
		),
	).toBe("ShakeHead");
	expect(errors).toEqual([]);
});

test("lists and plays every standing pose in the studio", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/?viewer=1&lang=en");
	const canvas = page.getByLabel("Model orbit preview");
	const picker = page.getByRole("combobox", { name: "Model", exact: true });
	await picker.selectOption("man-average-outfit");
	await expect(canvas).toHaveAttribute("data-model", "man-average-outfit", {
		timeout: 60_000,
	});
	const animation = page.getByRole("combobox", {
		name: "Animation",
		exact: true,
	});
	for (const [clip] of poses) {
		await expect(animation.locator(`option[value="${clip}"]`)).toHaveCount(1);
		await animation.selectOption(clip);
		await expect(canvas).toHaveAttribute("data-clip", clip);
	}
	expect(errors).toEqual([]);
});
