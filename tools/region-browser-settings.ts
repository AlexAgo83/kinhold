import { expect as assertion, type Locator, type Page } from "@playwright/test";
import fr from "../src/ui/catalogs/fr.json" with { type: "json" };

const expect = assertion.configure({ timeout: 0 });

export async function installRegionClock(
	page: Page,
	options: {
		portraits?: boolean;
		companions?: boolean;
		hour?: number;
		arrivalSeed?: number;
		atStart?: boolean;
		atHistory?: boolean | "camp" | "hamlet" | "village" | "ruin" | "far";
		worldSeed?: number;
		byWater?: boolean;
		/** Calm unless a scenario is about the scripted dusk pack or raiders: a fight pauses the game. */
		calm?: boolean;
	} = {},
) {
	await page.addInitScript((options) => {
		window.kinfallTestClock = { now: 0, calm: true, ...options };
	}, options);
}

export async function stepRegionClock(page: Page, milliseconds: number) {
	const now = await page.evaluate((step) => {
		const clock = window.kinfallTestClock;
		if (!clock) throw new Error("Missing browser test clock");
		clock.now += step;
		return clock.now;
	}, milliseconds);
	await expect(page.locator(".kf-base-time")).toHaveAttribute(
		"data-clock-sample",
		new RegExp(`"now":${now}\\}$`),
	);
}

// Use the low preset to give SwiftShader room for pointer input.
export async function setLowQuality(
	settings: Locator,
	minimumResolution = true,
) {
	const quality = settings.getByRole("group", { name: "Qualité", exact: true });
	const previousQuality = quality.getByRole("button", {
		name: "Valeur précédente pour Qualité",
	});
	await previousQuality.click();
	await previousQuality.click();
	await expect(quality).toContainText("Basse");
	const vegetation = settings.getByLabel("Densité de la végétation");
	await vegetation.press("Home");
	await expect(vegetation).toHaveValue("0.25");
	if (minimumResolution) {
		const resolution = settings.getByLabel("Échelle de résolution");
		await resolution.press("Home");
		await expect(resolution).toHaveValue("0.5");
	}
}

/**
 * Loads the first saved game from the home menu the way a player does: a click on a row selects it and shows
 * its detail (Charger, Renommer, Supprimer), and the Charger link starts the game. Enter on a row loads it at once.
 */
export async function loadFirstSave(page: Page) {
	await page.getByRole("button", { name: /^Charger une partie/ }).click();
	const saves = page.getByRole("dialog", { name: "Charger une partie" });
	await saves.locator(".kf-save-row").first().click();
	await saves.getByRole("link", { name: "Charger", exact: true }).click();
}

const settingsViewports = [
	{ width: 1366, height: 768 },
	{ width: 1440, height: 900 },
	{ width: 1920, height: 1080 },
	{ width: 2560, height: 1440 },
	{ width: 2934, height: 1674 },
];
const settingsScales = [75, 85, 100, 150];
const settingsThemes = ["parchment", "dusk"] as const;

export async function checkSettingsFit(page: Page) {
	const session = await page.context().newCDPSession(page);
	const settings = page.locator(".kf-settings[open]");
	const pause = page.locator(".kf-pause[open]");
	const open = page.getByRole("button", {
		name: fr.settingsTitle,
		exact: true,
	});
	const failures: Record<string, unknown>[] = [];
	const captureFolder = process.env.KINFALL_SETTINGS_CAPTURE_DIR;

	async function viewport(
		width: number,
		height: number,
		deviceScaleFactor: number,
	) {
		await session.send("Emulation.setDeviceMetricsOverride", {
			width,
			height,
			deviceScaleFactor,
			mobile: false,
		});
	}

	async function readSettings(
		entry: "home" | "pause",
		width: number,
		height: number,
		dpr: number,
		themes: readonly string[] = settingsThemes,
		scales: readonly number[] = settingsScales,
	) {
		// Read before Playwright can scroll the dialog or the footer into view.
		const rows = await settings.evaluate(
			(dialog, { themes, scales, scaleLabel, themeLabel }) => {
				const root = document.documentElement;
				const body = dialog.querySelector<HTMLElement>(".kf-settings__body");
				const footer = dialog.querySelector(".kf-settings__footer");
				const tabs = [
					...dialog.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
				];
				const [display] = tabs;
				const themeButton = dialog.querySelector<HTMLButtonElement>(
					`[aria-label="${themeLabel}"] .kf-stepper__value`,
				);
				const scaleControl = dialog.querySelector(
					`[aria-label="${scaleLabel}"]`,
				);
				if (
					!body ||
					!footer ||
					!display ||
					tabs.length !== 4 ||
					!scaleControl ||
					!themeButton
				)
					throw new Error("Missing settings controls");
				const buttons = [...footer.querySelectorAll("button")];
				const bodyCanScroll = getComputedStyle(body).overflowY === "auto";
				const windowBounds = new DOMRect(0, 0, innerWidth, innerHeight);
				const inside = (node: Element, bounds = windowBounds) => {
					const rect = node.getBoundingClientRect();
					return (
						rect.width > 0 &&
						rect.height > 0 &&
						rect.top >= bounds.top &&
						rect.left >= bounds.left &&
						rect.right <= bounds.right &&
						rect.bottom <= bounds.bottom
					);
				};
				const rows = [];
				for (const theme of themes) {
					display.click();
					for (
						let step = 0;
						step < 3 && localStorage.getItem("kinfall.ford.theme") !== theme;
						step++
					)
						themeButton.click();
					for (const scale of scales) {
						display.click();
						const current = Math.round(
							Number(root.style.getPropertyValue("--ford-scale")) * 100,
						);
						const forward = ((scale - current) / 5 + 16) % 16;
						const key = forward <= 8 ? "ArrowRight" : "ArrowLeft";
						for (let step = 0; step < Math.min(forward, 16 - forward); step++)
							scaleControl.dispatchEvent(new KeyboardEvent("keydown", { key }));
						for (const tab of tabs) {
							tab.click();
							const size = dialog.getBoundingClientRect();
							const footerVisible =
								buttons.length === 2 &&
								buttons.every((button) => {
									const { x, y, width, height } =
										button.getBoundingClientRect();
									return (
										inside(button) &&
										inside(button, size) &&
										button.contains(
											document.elementFromPoint(x + width / 2, y + height / 2),
										)
									);
								});
							const keys = dialog.querySelector(".kf-settings__keys");
							const lastKey = keys?.lastElementChild;
							const controls = tab.id === "tab-settingsControls";
							const { scrollHeight, clientHeight } = body;
							body.scrollTop = scrollHeight;
							const scrollTop = body.scrollTop;
							const fullKeyList =
								!controls ||
								Boolean(
									keys?.querySelectorAll("dt").length === 18 &&
										lastKey &&
										inside(lastKey, body.getBoundingClientRect()) &&
										inside(lastKey),
								);
							body.scrollTop = 0;
							dialog.scrollTop = dialog.scrollHeight;
							const dialogScrollTop = dialog.scrollTop;
							dialog.scrollTop = 0;
							const pause = document.querySelector(".kf-pause[open]");
							rows.push({
								tab: tab.textContent,
								theme,
								scale,
								applied:
									root.dataset.theme === theme &&
									Number(getComputedStyle(dialog).zoom) === scale / 100,
								viewport: [innerWidth, innerHeight, devicePixelRatio],
								bottom: size.bottom,
								inside: inside(dialog),
								footerVisible,
								bodyCanScroll,
								scrollHeight,
								clientHeight,
								scrollTop,
								dialogScrollTop,
								fullKeyList,
								pauseFits: !pause || inside(pause),
							});
						}
					}
				}
				return rows;
			},
			{ themes, scales, scaleLabel: fr.settingsScale, themeLabel: fr.theme },
		);
		for (const row of rows) {
			const label = `${entry} ${width}x${height} DPR ${dpr}`;
			console.log(`CHECK ${label} ${JSON.stringify(row)}`);
			const needsScroll =
				width === 1366 && row.tab === fr.settingsControls && row.scale === 150;
			if (
				!row.applied ||
				row.viewport[0] !== width ||
				row.viewport[1] !== height ||
				row.viewport[2] !== dpr ||
				!row.inside ||
				row.bottom > height ||
				!row.footerVisible ||
				!row.bodyCanScroll ||
				!row.fullKeyList ||
				!row.pauseFits ||
				row.dialogScrollTop !== 0 ||
				((needsScroll || row.scrollHeight > row.clientHeight + 1) &&
					row.scrollTop <= 0)
			)
				failures.push({ label, ...row });
		}
	}

	async function settingsMatrix(entry: "home" | "pause") {
		for (const dpr of [1, 1.5]) {
			for (const { width, height } of settingsViewports) {
				await viewport(width, height, dpr);
				await readSettings(entry, width, height, dpr);
			}
		}
	}

	async function checkGameDialog(dialog: Locator, kind: "pause" | "sheet") {
		for (const dpr of [1, 1.5]) {
			for (const { width, height } of settingsViewports) {
				await viewport(width, height, dpr);
				const rows = await dialog.evaluate(
					(dialog, { kind, scales, themes }) => {
						const root = document.documentElement;
						const tabs = [
							...dialog.querySelectorAll<HTMLButtonElement>(
								".kf-sheet-tabs > .kf-sheet-tab",
							),
						];
						const checks = kind === "sheet" ? tabs : [null];
						const controls = [
							...dialog.querySelectorAll(
								kind === "sheet"
									? ".kf-sheet-close, .kf-sheet-footer"
									: ".kf-pause__actions:not([hidden]) button",
							),
						];
						const rows = [];
						const viewportBounds = new DOMRect(0, 0, innerWidth, innerHeight);
						const visible = (element: Element, bounds = viewportBounds) => {
							const box = element.getBoundingClientRect();
							return (
								box.width > 0 &&
								box.height > 0 &&
								box.left >= bounds.left &&
								box.top >= bounds.top &&
								box.right <= bounds.right &&
								box.bottom <= bounds.bottom
							);
						};
						for (const theme of themes) {
							root.dataset.theme = theme;
							for (const scale of scales) {
								root.style.setProperty("--ford-scale", String(scale / 100));
								for (const tab of checks) {
									tab?.click();
									const body =
										dialog.querySelector<HTMLElement>(
											".kf-sheet-member:not([hidden]) .kf-sheet-page:not([hidden])",
										) ?? dialog;
									const bounds = dialog.getBoundingClientRect();
									const { scrollHeight, clientHeight } = body;
									const previousScrollTop = body.scrollTop;
									if (kind === "sheet") body.scrollTop = scrollHeight;
									const scrollTop = body.scrollTop;
									body.scrollTop = previousScrollTop;
									rows.push({
										theme,
										scale,
										tab: tab?.textContent,
										bottom: bounds.bottom,
										inside: visible(dialog),
										controlsVisible:
											controls.length >= 2 &&
											controls.every(
												(control) =>
													visible(control) && visible(control, bounds),
											),
										scrollHeight,
										clientHeight,
										scrollTop,
										pageScrolls:
											kind === "pause" ||
											(body !== dialog &&
												(scrollHeight <= clientHeight + 1 || scrollTop > 0)),
									});
								}
							}
						}
						return rows;
					},
					{ kind, scales: settingsScales, themes: settingsThemes },
				);
				assertion(rows.length).toBe(
					settingsScales.length *
						settingsThemes.length *
						(kind === "sheet" ? 3 : 1),
				);
				for (const row of rows) {
					const label = `${kind} ${width}x${height} DPR ${dpr}`;
					console.log(`CHECK ${label} ${JSON.stringify(row)}`);
					if (
						!row.inside ||
						row.bottom > height ||
						!row.controlsVisible ||
						!row.pageScrolls
					)
						failures.push({ label, ...row });
				}
			}
		}
	}

	await installRegionClock(page, { atStart: true });
	await viewport(1366, 768, 1);
	await page.goto("/");
	await open.click();
	await setLowQuality(settings);
	await page.evaluate(() => document.fonts.ready.then(() => undefined));
	if (!captureFolder) await settingsMatrix("home");

	// The game has its own document. Keep it open for the entire in-game matrix.
	await viewport(1366, 768, 1);
	const fixedTime = new Date();
	await page.clock.install();
	// Keep the pause target stable while the game and test advance performance time.
	await page.clock.setFixedTime(fixedTime);
	await page.goto("/?region=1");
	const canvas = page.locator("canvas[data-ready=true]");
	await assertion(canvas).toBeFocused();
	await page.getByRole("button", { name: /^Menu/ }).click();
	await open.click();
	if (captureFolder) {
		for (const [width, height, scale] of [
			[2934, 1674, 85],
			[1366, 768, 150],
			[375, 812, 150],
		] as const) {
			await page.setViewportSize({ width, height });
			await viewport(width, height, 1);
			for (const theme of settingsThemes) {
				await readSettings("pause", width, height, 1, [theme], [scale]);
				await stepRegionClock(page, 16);
				await page.clock.pauseAt(fixedTime);
				for (const tab of await settings.getByRole("tab").all()) {
					await tab.dispatchEvent("click");
					const name = (await tab.getAttribute("id"))
						?.replace("tab-settings", "")
						.toLowerCase();
					const path = `${captureFolder}/settings-${width}x${height}-${scale}-${theme}-${name}`;
					await page.screenshot({ path: `${path}.png` });
					if (name === "controls" && width === 1366) {
						await settings.locator(".kf-settings__body").evaluate((body) => {
							body.scrollTop = body.scrollHeight;
						});
						await page.screenshot({ path: `${path}-end.png` });
					}
				}
				await page.clock.resume();
			}
		}
		assertion(failures, "Capture viewport failures").toEqual([]);
		return;
	}

	// Pause animation frames after the real region and menu are ready. Resizing
	// the viewport then measures DOM layout without redrawing the WebGL scene.
	await page.clock.pauseAt(fixedTime);
	await settingsMatrix("pause");

	await viewport(1366, 768, 1);
	await settings
		.locator(".kf-settings__footer button")
		.last()
		.dispatchEvent("click");
	await assertion(settings).toBeHidden();
	await checkGameDialog(pause, "pause");
	await page.clock.resume();
	await page.keyboard.press("Escape");
	await assertion(canvas).toBeFocused();
	await page.keyboard.press("i");
	await assertion(page.locator(".kf-sheet[open]")).toBeVisible();
	await page.clock.pauseAt(fixedTime);
	await checkGameDialog(page.locator(".kf-sheet[open]"), "sheet");
	assertion(failures, "Dialog matrix failures").toEqual([]);
}
