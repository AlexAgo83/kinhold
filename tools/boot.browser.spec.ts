import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { homeThemeKey, musicResumeKey } from "../src/audio/music-resume";

import { checkSettingsFit } from "./region-browser-settings";

const { version, commit } = JSON.parse(
	readFileSync(
		new URL("../.cache/browser-dist/version.json", import.meta.url),
		"utf8",
	),
);

test.use({ locale: "fr-CA" });

test("writes music before opening Nouvelle partie and reads it in the creator", async ({
	page,
}) => {
	const beforeKey = `${musicResumeKey}.beforeNavigation`;
	const readKey = `${musicResumeKey}.creatorRead`;
	await page.clock.setFixedTime(new Date("2026-12-12T12:00:00Z"));
	await page.addInitScript(
		({ homeThemeKey, musicResumeKey, beforeKey, readKey }) => {
			const get = Storage.prototype.getItem;
			const set = Storage.prototype.setItem;
			let hiding = false;
			addEventListener(
				"pagehide",
				() => {
					hiding = true;
				},
				{ capture: true },
			);
			if (!location.search) set.call(sessionStorage, homeThemeKey, "1");
			Storage.prototype.setItem = function (key, value) {
				set.call(this, key, value);
				if (
					this === sessionStorage &&
					key === musicResumeKey &&
					!location.search &&
					!hiding
				)
					set.call(this, beforeKey, value);
			};
			Storage.prototype.getItem = function (key) {
				const value = get.call(this, key);
				if (
					this === sessionStorage &&
					key === musicResumeKey &&
					location.search === "?new=1" &&
					value
				)
					set.call(this, readKey, value);
				return value;
			};
			const start = AudioBufferSourceNode.prototype.start;
			AudioBufferSourceNode.prototype.start = function (...args) {
				start.apply(this, args);
				document.documentElement.dataset.musicStarted = "true";
			};
		},
		{ homeThemeKey, musicResumeKey, beforeKey, readKey },
	);

	await page.goto("/");
	// A real press starts Web Audio without triggering a button sound.
	await page.getByRole("heading", { name: "Kinhold", exact: true }).click();
	await page.waitForFunction(
		() => document.documentElement.dataset.musicStarted === "true",
	);
	await page
		.getByRole("link", { name: "Nouvelle partie", exact: true })
		.click();
	await page.waitForURL(/\?new=1$/);
	await page.waitForFunction(
		(key) => sessionStorage.getItem(key) !== null,
		readKey,
	);
	const [before, read] = await page.evaluate(
		(keys) =>
			keys.map((key) => JSON.parse(sessionStorage.getItem(key) ?? "null")),
		[beforeKey, readKey],
	);
	expect(before).toMatchObject({
		track: expect.any(String),
		position: expect.any(Number),
		savedAt: expect.any(Number),
	});
	expect(read).toMatchObject({ track: before.track, savedAt: before.savedAt });
});

test("opens on the main screen without console errors", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});

	await page.goto("/");
	await expect(page).toHaveTitle("Kinhold");
	await expect(page.locator("html")).toHaveAttribute("lang", "fr");
	await expect(
		page.getByText(`Version ${version} · ${commit.slice(0, 7)}`, {
			exact: true,
		}),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	).toBeVisible();
	await expect(page.getByRole("link", { name: /^Studio/ })).toBeVisible();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await expect(settings).toBeVisible();
	const quality = settings.getByRole("group", { name: "Qualité", exact: true });
	const previousQuality = quality.getByRole("button", {
		name: "Valeur précédente pour Qualité",
	});
	await previousQuality.click();
	await previousQuality.click();
	await expect(
		settings.getByRole("group", { name: "Ombres", exact: true }),
	).toContainText("Allégées");
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page.reload();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	await expect(
		quality.getByRole("button", { name: "Basse", exact: true }),
	).toBeVisible();
	expect(errors).toEqual([]);
});

test("keeps camera and combat settings across reload and resets them", async ({
	page,
}) => {
	await page.addInitScript(() => {
		if (!localStorage.getItem("kinfall.settings"))
			localStorage.setItem("kinfall.settings", '{"frameLimit":30}');
	});
	await page.goto("/");
	const open = page.getByRole("button", { name: "Réglages", exact: true });
	await open.click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	const controls = settings.getByRole("tab", { name: "Contrôles" });
	const game = settings.getByRole("tab", { name: "Jeu" });
	const speed = settings.getByRole("slider", { name: "Vitesse de la caméra" });
	const zoom = settings.getByRole("slider", { name: "Zoom arrière maximal" });
	const pause = settings.getByRole("checkbox", {
		name: "Pause quand on est attaqué",
	});
	const jump = settings.getByRole("checkbox", {
		name: "Centrer la caméra sur l'unité attaquée",
	});

	await expect(
		settings.getByRole("group", { name: "Limite d'images" }),
	).toContainText("30");
	await expect(settings.getByRole("checkbox")).toHaveCount(0);
	await expect(settings.getByRole("group", { name: "Ombres" })).toContainText(
		"Complètes",
	);
	await controls.click();
	await expect(speed).toHaveAttribute("aria-valuetext", "×1,0");
	await expect(zoom).toHaveAttribute("aria-valuetext", "×1,0");
	await speed.press("Home");
	await zoom.press("End");
	await game.click();
	await expect(
		settings.getByRole("heading", { name: "Général" }),
	).toBeVisible();
	await expect(settings.getByRole("heading", { name: "Combat" })).toBeVisible();
	await expect(pause).toBeChecked();
	await expect(jump).not.toBeChecked();
	await pause.uncheck();
	await jump.check();

	await page.reload();
	await open.click();
	await game.click();
	await expect(pause).not.toBeChecked();
	await expect(jump).toBeChecked();
	await controls.click();
	await expect(speed).toHaveAttribute("aria-valuetext", "×0,5");
	await expect(zoom).toHaveAttribute("aria-valuetext", "×2,0");
	await settings.getByRole("button", { name: "Valeurs par défaut" }).click();
	await expect(speed).toHaveAttribute("aria-valuetext", "×1,0");
	await expect(zoom).toHaveAttribute("aria-valuetext", "×1,0");
	await game.click();
	await expect(pause).toBeChecked();
	await expect(jump).not.toBeChecked();
});

test("keeps settings in the viewport from home and pause across scales and themes", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await checkSettingsFit(page);
});
