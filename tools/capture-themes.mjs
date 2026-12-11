/** @returns {("light" | "dark")[]} */
export function captureThemes() {
	const value = process.env.KH_THEMES ?? "light";
	const themes = new Set();
	for (const entry of value.split(",")) {
		const theme = entry.trim();
		if (theme !== "light" && theme !== "dark") {
			throw new Error(
				`Invalid KH_THEMES entry ${JSON.stringify(theme)}. Expected light or dark.`,
			);
		}
		themes.add(theme);
	}
	return [...themes];
}

export const pageThemes = /** @type {const} */ (["parchment", "dusk"]);

/** @param {(typeof pageThemes)[number]} theme */
export function capturesPageTheme(theme) {
	return captureThemes().includes(theme === "parchment" ? "light" : "dark");
}

/**
 * @param {import("@playwright/test").Page} page
 * @param {(typeof pageThemes)[number]} theme
 */
export async function setPageTheme(page, theme) {
	await page.evaluate((value) => {
		document.documentElement.dataset.theme = value;
	}, theme);
}

/**
 * @param {import("@playwright/test").Page} page
 * @param {(typeof pageThemes)[number]} theme
 * @param {import("@playwright/test").PageScreenshotOptions & {path: string}} options
 */
export async function captureTheme(page, theme, options) {
	if (capturesPageTheme(theme)) await page.screenshot(options);
}
