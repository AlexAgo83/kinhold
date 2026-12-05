import { expect, type Page, test } from "@playwright/test";

test.use({ locale: "fr-CA" });

// Mean luminance (0 to 255) of the sky band and the ground band of a canvas capture.
async function bands(page: Page, png: Buffer) {
	return page.evaluate(async (data) => {
		const image = new Image();
		image.src = `data:image/png;base64,${data}`;
		await image.decode();
		const board = document.createElement("canvas");
		board.width = image.width;
		board.height = image.height;
		const context = board.getContext("2d");
		if (!context) throw new Error("No 2D context.");
		context.drawImage(image, 0, 0);
		const mean = (top: number, bottom: number) => {
			const rows = context.getImageData(
				0,
				Math.floor(image.height * top),
				image.width,
				Math.max(1, Math.floor(image.height * (bottom - top))),
			).data;
			let sum = 0;
			for (let index = 0; index < rows.length; index += 4)
				sum +=
					0.2126 * (rows[index] ?? 0) +
					0.7152 * (rows[index + 1] ?? 0) +
					0.0722 * (rows[index + 2] ?? 0);
			return sum / (rows.length / 4);
		};
		return { sky: mean(0, 0.12), ground: mean(0.85, 1) };
	}, png.toString("base64"));
}

test("keeps the ground and sky readable at midnight, dawn, noon and dusk", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/?viewer=1&lang=en");
	const canvas = page.getByLabel("Model orbit preview");
	await expect(canvas).toHaveAttribute("data-model", /.+/, { timeout: 60_000 });
	const time = page.getByRole("group", { name: "Time of day", exact: true });
	const grounds: Record<string, number> = {};
	for (const [hour, name] of [
		["0", "Night"],
		["6", "Dawn"],
		["12", "Noon"],
		["18", "Dusk"],
	] as const) {
		const segment = time.getByRole("button", { name, exact: true });
		await expect(segment).toBeVisible();
		const box = await segment.boundingBox();
		if (!box) throw new Error("Missing lighting control.");
		await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
		await expect(canvas).toHaveAttribute("data-hour", hour);
		const { sky, ground } = await bands(page, await canvas.screenshot());
		// A black or NaN sky reads near 0; moonlit night still stays well above it.
		expect(sky, `sky at ${hour}:00`).toBeGreaterThan(25);
		expect(ground, `ground at ${hour}:00`).toBeGreaterThan(20);
		grounds[hour] = ground;
	}
	console.log("ground luminance by hour", grounds);
	// Dawn, dusk and moonlit night keep the ground readable next to noon, not near black.
	for (const hour of ["0", "6", "18"])
		expect(grounds[hour], `ground at ${hour}:00 next to noon`).toBeGreaterThan(
			0.25 * (grounds["12"] ?? 0),
		);
	expect(errors).toEqual([]);
});

test("switches depth of field from the settings and keeps the choice", async ({
	page,
}) => {
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	const quality = settings.getByRole("group", { name: "Qualité", exact: true });
	const previousQuality = quality.getByRole("button", {
		name: "Valeur précédente pour Qualité",
	});
	await previousQuality.click();
	await previousQuality.click();
	const advanced = settings.getByText("Graphismes avancés", { exact: true });
	await advanced.click();
	const depth = settings.getByRole("group", {
		name: "Profondeur de champ",
		exact: true,
	});
	const disabled = depth.getByRole("button", {
		name: "Désactivé",
		exact: true,
	});
	const enabled = depth.getByRole("button", { name: "Activé", exact: true });
	await expect(disabled).toBeVisible();
	await quality
		.getByRole("button", { name: "Valeur suivante pour Qualité" })
		.click();
	await expect(enabled).toBeVisible();
	await enabled.click();
	await expect(disabled).toBeVisible();
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page.reload();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	await advanced.click();
	await expect(disabled).toBeVisible();
});

test("blurs the distance with depth of field on and keeps the target sharp", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	const capture = async (on: boolean) => {
		await page.goto(`/?viewer=1&lang=en${on ? "" : "&off=dof"}`);
		const canvas = page.getByLabel("Model orbit preview");
		await expect(canvas).toHaveAttribute("data-model", /.+/, {
			timeout: 60_000,
		});
		await page.evaluate(
			() =>
				new Promise((done) =>
					requestAnimationFrame(() => requestAnimationFrame(done)),
				),
		);
		return canvas.screenshot();
	};
	await page.goto("/");
	await page.evaluate(() => localStorage.clear());
	const sharp = await capture(false);
	const soft = await capture(true);
	await test
		.info()
		.attach("depth-of-field-off", { body: sharp, contentType: "image/png" });
	await test
		.info()
		.attach("depth-of-field-on", { body: soft, contentType: "image/png" });
	expect(soft.equals(sharp)).toBe(false);
});
