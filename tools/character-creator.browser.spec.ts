import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
	capturesPageTheme,
	captureTheme,
	pageThemes,
	setPageTheme,
} from "./capture-themes.mjs";

test.use({ locale: "fr-CA", reducedMotion: "reduce", colorScheme: "light" });

const modelExpect = expect.configure({ timeout: 60_000 });

async function bounds(locator: Locator) {
	await expect(locator).toBeInViewport();
	const box = await locator.boundingBox();
	if (!box) throw new Error("Missing bounds for mouse target");
	return box;
}

async function mouseClick(page: Page, locator: Locator) {
	const { x, y, width, height } = await bounds(locator);
	await page.mouse.click(x + width / 2, y + height / 2);
}

for (const viewport of [{ width: 1366, height: 800 }]) {
	test(`uses the character creator at ${viewport.width}px`, async ({
		page,
	}) => {
		await page.setViewportSize(viewport);
		await page.goto("/?new=1");
		const canvas = page.getByLabel("Aperçu du personnage");
		const creator = page.getByRole("main", { name: "Création du personnage" });
		const rail = creator.getByRole("navigation", {
			name: "Familles de création",
		});
		const preview = creator.getByRole("group", {
			name: "Commandes de l’aperçu",
		});
		await modelExpect(canvas).toHaveAttribute("data-ready", "true");
		await expect(page.locator(".kf-loading")).toHaveCount(0);
		await modelExpect(canvas).toHaveAttribute(
			"data-model",
			"man-average-outfit",
		);
		// The base characters carry one face and several hair styles.
		await modelExpect(canvas).toHaveAttribute("data-hair-style", /\S+/);
		await expect(creator.locator("select")).toHaveCount(0);
		const body = creator.getByRole("region", { name: "Corps", exact: true });

		for (const theme of pageThemes) {
			await page.emulateMedia({
				colorScheme: theme === "parchment" ? "light" : "dark",
			});
			await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
			await expect(body).toHaveCSS("animation-name", "none");
			await captureTheme(page, theme, {
				path: join(
					".jarvis-artifacts",
					`creator-${viewport.width}x${viewport.height}-${theme}.png`,
				),
				animations: "disabled",
			});
		}
		await page.emulateMedia({ colorScheme: "light" });
		await expect(page.locator("html")).toHaveAttribute(
			"data-theme",
			"parchment",
		);

		const selected = rail.getByRole("button", { name: "Corps", exact: true });
		await mouseClick(page, selected);
		await page.keyboard.press("Tab");
		await page.keyboard.press("Shift+Tab");
		await expect(selected).toBeFocused();
		// Desktop game: keyboard focus draws no ring in either theme.
		for (const theme of pageThemes) {
			await setPageTheme(page, theme);
			await expect(selected).toHaveCSS("outline-style", "none");
		}
		await setPageTheme(page, "parchment");

		// Creator inputs and model state are independent of the UI theme.

		const shoulder = body.getByRole("slider", { name: "Carrure" });
		const slider = await bounds(shoulder);
		await modelExpect(canvas).toHaveAttribute("data-shoulder-wide", "0");
		await page.mouse.move(
			slider.x + slider.width * 0.45,
			slider.y + slider.height / 2,
		);
		await page.mouse.down();
		await page.mouse.move(
			slider.x + slider.width - 1,
			slider.y + slider.height / 2,
			{ steps: 4 },
		);
		await page.mouse.up();
		await expect(shoulder).toHaveValue("1.3");
		await modelExpect(canvas).toHaveAttribute("data-shoulder-wide", "1");

		const silhouette = body.getByRole("group", { name: "Silhouette" });
		await mouseClick(
			page,
			silhouette.getByRole("button", {
				name: "Valeur suivante pour Silhouette",
			}),
		);
		await expect(silhouette).toContainText("Femme");
		await modelExpect(canvas).toHaveAttribute(
			"data-model",
			"woman-average-outfit",
		);
		await page.keyboard.press("ArrowRight");
		await expect(silhouette).toContainText("Homme");
		await modelExpect(canvas).toHaveAttribute(
			"data-model",
			"man-average-outfit",
		);
		await modelExpect(canvas).toHaveAttribute("data-ready", "true");

		const bodyRadius = Number(await canvas.getAttribute("data-radius"));
		const bodyTarget = Number(await canvas.getAttribute("data-target-y"));
		await mouseClick(
			page,
			preview.getByRole("button", { name: "Visage", exact: true }),
		);
		await modelExpect(canvas).toHaveAttribute("data-framing", "face");
		expect(Number(await canvas.getAttribute("data-radius"))).toBeLessThan(
			bodyRadius,
		);
		expect(Number(await canvas.getAttribute("data-target-y"))).toBeGreaterThan(
			bodyTarget,
		);
		await mouseClick(
			page,
			preview.getByRole("button", { name: "Corps entier", exact: true }),
		);
		await modelExpect(canvas).toHaveAttribute("data-framing", "body");
		const angle = async () => Number(await canvas.getAttribute("data-alpha"));
		const initialAngle = await angle();
		await mouseClick(
			page,
			preview.getByRole("button", { name: "Tourner à gauche" }),
		);
		await modelExpect.poll(angle).toBeLessThan(initialAngle);
		await mouseClick(
			page,
			preview.getByRole("button", { name: "Tourner à droite" }),
		);
		await modelExpect.poll(angle).toBeCloseTo(initialAngle, 5);
		for (const [current, next, hour] of [
			["Jour", "Crépuscule", "18.5"],
			["Crépuscule", "Nuit", "1"],
			["Nuit", "Jour", "14"],
		] as const) {
			await mouseClick(
				page,
				preview.getByRole("button", { name: current, exact: true }),
			);
			await expect(
				preview.getByRole("button", { name: next, exact: true }),
			).toBeVisible();
			await modelExpect(canvas).toHaveAttribute("data-hour", hour);
		}

		for (const family of ["Visage", "Pilosité", "Tenue", "Origine"]) {
			await mouseClick(
				page,
				rail.getByRole("button", { name: family, exact: true }),
			);
			await expect(
				creator.getByRole("region", { name: family, exact: true }),
			).toBeVisible();
		}
		{
			// A face setting follows the mouse to the end of its slider.
			await mouseClick(
				page,
				rail.getByRole("button", { name: "Visage", exact: true }),
			);
			const nose = creator
				.getByRole("region", { name: "Visage", exact: true })
				.getByRole("slider", { name: "Nez" });
			const track = await bounds(nose);
			await page.mouse.click(
				track.x + track.width - 2,
				track.y + track.height / 2,
			);
			await expect(nose).toHaveValue("1");
		}
		{
			// A hair colour swatch takes a click and the preview draws it.
			await mouseClick(
				page,
				rail.getByRole("button", { name: "Pilosité", exact: true }),
			);
			const white = creator
				.getByRole("group", { name: "Couleur des cheveux" })
				.getByRole("button", { name: "Teinte 23", exact: true });
			await mouseClick(page, white);
			await expect(white).toHaveAttribute("aria-pressed", "true");
			await modelExpect(canvas).toHaveAttribute("data-hair-tone", "#e4e1dc");
		}
		{
			// A skin tone swatch and a layer take clicks, and the preview draws the tone.
			await mouseClick(
				page,
				rail.getByRole("button", { name: "Teint", exact: true }),
			);
			const deep = creator
				.getByRole("group", { name: "Teinte de peau" })
				.getByRole("button", { name: "Teinte 20", exact: true });
			await mouseClick(page, deep);
			await expect(deep).toHaveAttribute("aria-pressed", "true");
			await modelExpect(canvas).toHaveAttribute("data-skin", "#73492c");
			const freckles = creator.getByRole("group", {
				name: "Taches de rousseur",
				exact: true,
			});
			const before = await freckles.locator(".kf-stepper__value").textContent();
			await mouseClick(
				page,
				freckles.getByRole("button", {
					name: "Valeur suivante pour Taches de rousseur",
				}),
			);
			await expect(freckles.locator(".kf-stepper__value")).not.toHaveText(
				before ?? "",
			);
		}
		await mouseClick(page, selected);

		const sliders = body.getByRole("slider");
		const values = () =>
			sliders.evaluateAll((inputs) =>
				inputs.map((input) => (input as HTMLInputElement).value),
			);
		const original = await values();
		const appearance = () =>
			canvas.evaluate(({ dataset }) => ({
				model: dataset.model,
				head: dataset.headStyle,
				hair: dataset.hairStyle,
				beard: dataset.beardStyle,
				skin: dataset.skin,
				hairTone: dataset.hairTone,
			}));
		const originalAppearance = await appearance();
		const random = creator.getByRole("button", { name: "Au hasard" });
		await random.scrollIntoViewIfNeeded();
		let previous = { sliders: original, face: originalAppearance };
		let beforeSecond = previous;
		for (let press = 0; press < 2; press++) {
			beforeSecond = previous;
			await modelExpect(random).toBeEnabled();
			await mouseClick(page, random);
			await modelExpect
				.poll(async () => (await appearance()).skin)
				.not.toBe(previous.face.skin);
			previous = { sliders: await values(), face: await appearance() };
			expect(previous.face.hair).toBeTruthy();
			expect(previous.face.hair).not.toBe(beforeSecond.face.hair);
			expect(previous.face.hairTone).not.toBe(beforeSecond.face.hairTone);
			for (const [index, value] of previous.sliders.entries())
				expect(value).not.toBe(beforeSecond.sliders[index]);
		}
		await mouseClick(page, creator.getByRole("button", { name: "Annuler" }));
		await modelExpect.poll(appearance).toEqual(beforeSecond.face);
		expect(await values()).toEqual(beforeSecond.sliders);

		const height = body.getByRole("slider", { name: "Taille" });
		const heightReading = height.locator("..").locator(".kf-creator__reading");
		await height.scrollIntoViewIfNeeded();
		const track = await bounds(height);
		const y = track.y + track.height / 2;
		await page.mouse.move(track.x + track.width / 2, y);
		await page.mouse.down();
		await page.mouse.move(track.x + track.width - 1, y, { steps: 4 });
		const maximum = Number(await height.getAttribute("max"));
		const step = Number(await height.getAttribute("step"));
		const meters = (ratio: number) =>
			new Intl.NumberFormat("fr", {
				style: "unit",
				unit: "meter",
				minimumFractionDigits: 2,
				maximumFractionDigits: 2,
			}).format(ratio * 1.72);
		const maximumReading = meters(maximum);
		await expect(heightReading).toHaveText(maximumReading);
		await expect(height).toHaveAttribute("aria-valuetext", maximumReading);
		await page.mouse.up();
		await page.keyboard.press("ArrowLeft");
		const keyboardReading = meters(maximum - step);
		await expect(heightReading).toHaveText(keyboardReading);
		await expect(height).toHaveAttribute("aria-valuetext", keyboardReading);

		await page.keyboard.press("Escape");
		await expect(page).toHaveURL("/");
	});
}

test("keeps the standing figure grounded and framed through repeated body input", async ({
	page,
}) => {
	// Loads both figures cold under SwiftShader, one after the other.
	test.slow();
	await page.setViewportSize({ width: 1366, height: 800 });
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.goto("/?new=1");
	const canvas = page.getByLabel("Aperçu du personnage");
	const body = page.getByRole("region", { name: "Corps", exact: true });
	const sliders = body.getByRole("slider");
	const revision = () => canvas.getAttribute("data-preview-revision");
	const changed = async (before: string | null) => {
		await modelExpect.poll(revision).not.toBe(before);
	};
	let standingStill = false;
	async function checkFigure() {
		const sample = await canvas.getAttribute("data-geometry");
		if (!sample) throw new Error("Missing geometry for the drawn preview");
		const { groundError, soleErrors, viewport } = JSON.parse(sample);
		expect(groundError).toBeLessThanOrEqual(0.01);
		if (standingStill) {
			expect(soleErrors).toHaveLength(2);
			for (const error of soleErrors) {
				expect(typeof error).toBe("number");
				expect(error).toBeLessThanOrEqual(0.01);
			}
		}
		expect(viewport.x).toBeLessThan(1);
		expect(viewport.y).toBeLessThan(1);
	}
	const maintainPose = async (change: () => Promise<unknown>) => {
		const before = await revision();
		await change();
		await changed(before);
		await checkFigure();
	};
	await modelExpect(canvas).toHaveAttribute("data-ready", "true");
	await modelExpect(canvas).toHaveAttribute("data-preview-revision", /\d+/);
	const build = body.getByRole("slider", { name: "Corpulence" });
	const { x, y, width, height } = await bounds(build);
	const row = y + height / 2;
	await page.mouse.move(x + width / 2, row);
	await page.mouse.down();
	for (const [position, value] of [
		[x + width - 1, "1"],
		[x + 1, "-1"],
		[x + width / 2, /^0(?:\.01)?$/],
	] as const) {
		await maintainPose(async () => {
			// A few moves are enough to prove the drag; each one draws a full figure under SwiftShader.
			await page.mouse.move(position, row, { steps: 4 });
			await modelExpect(build).toHaveValue(value);
		});
	}
	await page.mouse.up();
	await page.emulateMedia({ reducedMotion: "reduce" });
	standingStill = true;
	await maintainPose(() =>
		build.evaluate((element) => {
			const input = element as HTMLInputElement;
			input.value = "0";
			input.dispatchEvent(new Event("input", { bubbles: true }));
		}),
	);

	const frame = (name: string) =>
		page
			.getByRole("group", { name: "Commandes de l’aperçu" })
			.getByRole("button", { name, exact: true });
	const random = page.getByRole("button", { name: "Au hasard" });
	const nextBody = body.getByRole("button", {
		name: "Valeur suivante pour Silhouette",
	});
	const captureDark = capturesPageTheme("dusk");
	for (const model of ["man", "woman"]) {
		if (model === "woman") {
			await page.reload();
			await modelExpect(canvas).toHaveAttribute("data-ready", "true");
			await nextBody.click();
		}
		await modelExpect(canvas).toHaveAttribute(
			"data-model",
			`${model}-average-outfit`,
		);
		await modelExpect(canvas).toHaveAttribute("data-ready", "true");

		async function capture(state: string) {
			await checkFigure();
			for (const [mode, label] of [
				["body", "Corps entier"],
				["face", "Visage"],
			] as const) {
				await frame(label).click();
				await modelExpect(canvas).toHaveAttribute("data-framing", mode);
				for (const theme of pageThemes) {
					if (theme === "dusk") {
						if (!captureDark) continue;
						await setPageTheme(page, theme);
					}
					await captureTheme(page, theme, {
						path: join(
							".jarvis-artifacts",
							`creator-1366x800-${model}-${state}-${mode}${theme === "dusk" ? "-dusk" : ""}.png`,
						),
						animations: "disabled",
					});
				}
				if (captureDark) await setPageTheme(page, "parchment");
			}
			await frame("Corps entier").click();
			await modelExpect(canvas).toHaveAttribute("data-framing", "body");
		}
		await capture("default");

		const initial = await sliders.evaluateAll((inputs) =>
			inputs.map((input) => (input as HTMLInputElement).value),
		);
		for (const bound of ["min", "max"] as const) {
			for (const slider of await sliders.all()) {
				await maintainPose(() =>
					slider.evaluate((element, bound) => {
						const input = element as HTMLInputElement;
						for (let event = 0; event < 16; event++) {
							input.value =
								input[
									event % 2 === 0 ? (bound === "min" ? "max" : "min") : bound
								];
							input.dispatchEvent(new Event("input", { bubbles: true }));
						}
					}, bound),
				);
			}
			await capture(bound);
		}

		// Keep the current silhouette for both recorded rerolls and seed the
		// remaining draws so the proof images stay reproducible.
		for (let roll = 1; roll <= 2; roll++) {
			await maintainPose(() =>
				random.evaluate((button, roll) => {
					const realRandom = Math.random;
					let seed = roll;
					let first = true;
					Math.random = () => {
						if (first) {
							first = false;
							return 0.75;
						}
						seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
						return seed / 2 ** 32;
					};
					try {
						(button as HTMLButtonElement).click();
					} finally {
						Math.random = realRandom;
					}
				}, roll),
			);
			await modelExpect(canvas).toHaveAttribute(
				"data-model",
				`${model}-average-outfit`,
			);
			await capture(`random-${roll}`);
		}
		await maintainPose(() =>
			sliders.evaluateAll((inputs, initial) => {
				for (const [index, control] of inputs.entries()) {
					const input = control as HTMLInputElement;
					input.value = initial[index] ?? input.value;
					input.dispatchEvent(new Event("input", { bubbles: true }));
				}
			}, initial),
		);
	}
});
