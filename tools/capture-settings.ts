/** The settings window with the advanced graphics open: its footer must stay reachable, wide and narrow. */
import type { Locator, Page } from "@playwright/test";

export async function settingsShots(
	page: Page,
	_canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	for (const [name, size] of [
		["wide", { width: 1366, height: 768 }],
		["narrow", { width: 375, height: 667 }],
	] as const) {
		await page.setViewportSize(size);
		await page.getByRole("button", { name: /^Menu/ }).click();
		await page.getByRole("button", { name: "Réglages", exact: true }).click();
		const dialog = page.locator(".kf-settings[open]");
		await dialog.waitFor();
		await dialog.getByRole("tab", { name: /Affichage/ }).click();
		await dialog.locator("summary", { hasText: /avancés/ }).click();
		await shot(`settings-${name}-open`);
		const close = dialog.getByRole("button", { name: "Fermer" }).last();
		await dialog.locator(".kf-settings__body").evaluate((body) => {
			body.scrollTop = body.scrollHeight;
		});
		await shot(`settings-${name}-scrolled`);
		const box = await close.boundingBox();
		console.log(
			`SETTINGS ${name}: close button ${JSON.stringify(box)} in a ${size.width}x${size.height} window`,
		);
		await close.dispatchEvent("click");
		await page.keyboard.press("Escape");
	}
}
