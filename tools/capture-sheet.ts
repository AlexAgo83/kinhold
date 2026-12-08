/** The character sheet after the inventory redesign, wide and narrow. */
import type { Locator, Page } from "@playwright/test";

export async function sheetShots(
	page: Page,
	_canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	for (const [name, size] of [
		["wide", { width: 1366, height: 768 }],
		["narrow", { width: 375, height: 667 }],
	] as const) {
		await page.setViewportSize(size);
		await page.keyboard.press("i");
		await page.locator(".kf-sheet[open]").waitFor();
		await page.waitForTimeout(1500);
		await shot(`sheet-${name}`);
		await page.keyboard.press("Escape");
	}
}
