// Capture the character preview for each body model at both bounds of one Body slider.
// Usage: KINFALL_URL=http://host:port/ node tools/figure-captures.mjs [slider label] [output folder]
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const url = process.env.KINFALL_URL ?? "http://localhost:5173/";
const [label = "Carrure", out = "figure-captures"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
	args: [
		"--use-angle=swiftshader",
		"--enable-unsafe-swiftshader",
		"--ignore-gpu-blocklist",
	],
});
const page = await browser.newPage({
	viewport: { width: 1366, height: 800 },
	locale: "fr-CA",
	reducedMotion: "reduce",
});
page.setDefaultTimeout(180_000);
page.on("pageerror", (error) => console.log("page error:", error.message));
const canvas = page.getByLabel("Aperçu du personnage");
const body = page.getByRole("region", { name: "Corps", exact: true });
for (const model of ["man", "woman"]) {
	await page.goto(`${url}?new=1`);
	await canvas.and(page.locator("[data-ready=true]")).waitFor();
	if (model === "woman")
		await body
			.getByRole("button", { name: "Valeur suivante pour Silhouette" })
			.click();
	await page.locator(`[data-model=${model}-average-outfit]`).waitFor();
	const slider = body.getByRole("slider", { name: label });
	for (const key of ["Home", "End"]) {
		await slider.focus();
		await page.keyboard.press(key);
		// SwiftShader draws a few frames a second: let the preview settle.
		await page.waitForTimeout(4000);
		const value = await slider.inputValue();
		const path = `${out}/${model}-${label}-${value}.png`;
		await canvas.screenshot({ path });
		console.log(path);
	}
}
await browser.close();
