import { expect, type Locator, type Page } from "@playwright/test";

/** A right press held in place until `shown` appears, then released: the way the actions menu opens. */
export async function holdRight(
	page: Page,
	point: { x: number; y: number },
	shown: Locator,
) {
	await page.mouse.move(point.x, point.y);
	await page.mouse.down({ button: "right" });
	await expect.poll(() => shown.isVisible(), { timeout: 10_000 }).toBe(true);
	await page.mouse.up({ button: "right" });
}
