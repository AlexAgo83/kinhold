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
