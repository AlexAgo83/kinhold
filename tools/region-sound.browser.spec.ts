import { expect as assertion, test } from "@playwright/test";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";

// Like the other region specs: the region loads cold under SwiftShader, well past the 5 s assertion default.
test.describe.configure({ timeout: 180_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({ locale: "fr-CA" });

declare global {
	interface Window {
		kinfallAudio?: AudioContext;
	}
}

test("the Sound tab sets volumes and the camera carries the ears", async ({
	page,
}) => {
	await installRegionClock(page);
	// Keep the context the game creates, to read its listener.
	await page.addInitScript(() => {
		const Original = window.AudioContext;
		window.AudioContext = class extends Original {
			constructor(options?: AudioContextOptions) {
				super(options);
				window.kinfallAudio = this;
			}
		};
	});
	await page.setViewportSize({ width: 960, height: 650 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("tab", { name: "Son" }).click();
	// Real input: focus the music slider and step it down from 60 % to 50 % with the keyboard.
	const music = settings.getByRole("slider", { name: "Musique" });
	await music.focus();
	await page.keyboard.press("ArrowLeft");
	await page.keyboard.press("ArrowLeft");
	expect(await music.inputValue()).toBe("0.5");
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	const stored = await page.evaluate(
		() => JSON.parse(localStorage.getItem("kinfall.settings") ?? "{}").sound,
	);
	expect(stored.music).toBeCloseTo(0.5);

	await page.goto("/?region=1");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	// Audio starts on the first press; the ears then follow the camera, above the ground.
	await page.mouse.click(480, 300);
	await stepRegionClock(page, 500);
	const ears = await page.evaluate(() => {
		const listener = window.kinfallAudio?.listener;
		return listener && [listener.positionY.value, listener.forwardY.value];
	});
	expect(ears?.[0]).toBeGreaterThan(1);
	// The camera looks down on the region: the ears face partly downward.
	expect(ears?.[1]).toBeLessThan(0);
});
