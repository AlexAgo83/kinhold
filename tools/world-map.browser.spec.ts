import { writeFile } from "node:fs/promises";
import { expect as assertion, test } from "@playwright/test";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";

// Real input on the map of the Broad: the key and the button open it, a drag and the wheel move and zoom it, the buttons
// zoom and recentre it, and Escape, the key and the Fermer button close it.
test.describe.configure({ timeout: 180_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({ locale: "fr-CA" });

/** The view the map says it shows: the plan point at its middle and the metres a pixel covers. */
const viewOf = async (stage: import("@playwright/test").Locator) => {
	const [x, y, metresPerPixel] = (
		(await stage.getAttribute("data-view")) ?? "0 0 0"
	)
		.split(" ")
		.map(Number);
	return { x: x ?? 0, y: y ?? 0, metresPerPixel: metresPerPixel ?? 0 };
};

for (const size of [
	{ width: 1366, height: 768 },
	{ width: 1280, height: 720 },
]) {
	test(`the map opens on its key and its button, pans, zooms and closes at ${size.width}x${size.height}`, async ({
		page,
	}, testInfo) => {
		await installRegionClock(page);
		await page.setViewportSize(size);
		await page.goto("/");
		await page.getByRole("button", { name: "Réglages", exact: true }).click();
		const settings = page.getByRole("dialog", { name: "Réglages" });
		await setLowQuality(settings);
		await settings.getByRole("button", { name: "Fermer", exact: true }).click();
		await page.goto("/?region=1");
		const game = page.locator("canvas[data-ready=true]");
		await expect(game).toBeFocused();
		await stepRegionClock(page, 500);

		const button = page.locator(".kf-hud-map");
		const map = page.getByRole("dialog", { name: "Carte du Broad" });
		const stage = map.locator(".kf-world-map__stage");
		// With KH_MAP_CAPTURES set the pictures also go to that folder, named by step and window, for a person to read.
		const shot = async (name: string) => {
			const body = await page.screenshot();
			await testInfo.attach(name, { body, contentType: "image/png" });
			const folder = process.env.KH_MAP_CAPTURES;
			if (folder)
				await writeFile(
					`${folder}/${name}-${size.width}x${size.height}.png`,
					body,
				);
		};

		// Closed: the button sits under the top bar and tells its key.
		await expect(button).toBeVisible();
		await expect(button).toContainText("Carte");
		await expect(map).toBeHidden();
		await shot("map-closed");

		// The key opens it, and the terrain paints.
		await page.keyboard.press("m");
		await expect(map).toBeVisible();
		await expect(map.locator("canvas")).toHaveAttribute(
			"data-terrain",
			"ready",
			{
				timeout: 60_000,
			},
		);
		await expect(map).toContainText("Exploré");
		await expect(map).toContainText("du Broad");
		await expect(map).toContainText("La compagnie se trouve en");
		await expect(map).toContainText("Légende");
		await shot("map-open");

		// Zooming out to the end shows the whole Broad.
		for (let step = 0; step < 14; step++)
			await map.getByRole("button", { name: "Dézoomer", exact: true }).click();
		await expect
			.poll(async () => (await viewOf(stage)).metresPerPixel)
			.toBeGreaterThan(40);
		await shot("map-whole");
		await map.getByRole("button", { name: "Centrer sur la compagnie" }).click();
		await expect
			.poll(async () => (await viewOf(stage)).metresPerPixel)
			.toBeCloseTo(24, 0);
		const recentred = await viewOf(stage);

		// A drag moves the ground with the pointer.
		const box = await stage.boundingBox();
		if (!box) throw new Error("The map has no picture area");
		const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
		await page.mouse.move(middle.x, middle.y);
		await page.mouse.down();
		await page.mouse.move(middle.x + 120, middle.y + 60, { steps: 6 });
		await page.mouse.up();
		await expect
			.poll(async () => (await viewOf(stage)).x)
			.toBeLessThan(recentred.x - 100);
		const dragged = await viewOf(stage);
		expect(dragged.y).toBeGreaterThan(recentred.y + 50);
		await shot("map-dragged");

		// The wheel zooms in; the minus button zooms back out; the plus button zooms in.
		await page.mouse.wheel(0, -300);
		await expect
			.poll(async () => (await viewOf(stage)).metresPerPixel)
			.toBeLessThan(dragged.metresPerPixel);
		const zoomed = await viewOf(stage);
		await map.getByRole("button", { name: "Dézoomer", exact: true }).click();
		await expect
			.poll(async () => (await viewOf(stage)).metresPerPixel)
			.toBeGreaterThan(zoomed.metresPerPixel);
		const out = await viewOf(stage);
		await map.getByRole("button", { name: "Zoomer", exact: true }).click();
		await expect
			.poll(async () => (await viewOf(stage)).metresPerPixel)
			.toBeLessThan(out.metresPerPixel);

		// Recentre puts the company in the middle at the fixed zoom.
		await map.getByRole("button", { name: "Centrer sur la compagnie" }).click();
		await expect
			.poll(async () => (await viewOf(stage)).metresPerPixel)
			.toBeCloseTo(24, 0);
		await shot("map-recentred");

		// Escape closes it and gives the keyboard back to the game.
		await page.keyboard.press("Escape");
		await expect(map).toBeHidden();
		await expect(game).toBeFocused();
		await shot("map-after-escape");

		// The key opens it again and, pressed once more, closes it.
		await page.keyboard.press("m");
		await expect(map).toBeVisible();
		await page.keyboard.press("m");
		await expect(map).toBeHidden();
		await expect(game).toBeFocused();

		// The button opens it, and the Fermer button closes it.
		await button.click();
		await expect(map).toBeVisible();
		await map.getByRole("button", { name: /^Fermer/ }).click();
		await expect(map).toBeHidden();
		await expect(game).toBeFocused();
	});
}

// The camera on the map: the wedge is drawn from where the camera stands, looks the way the camera looks, and turns when
// the camera is turned with the middle button. The map says it in `data-camera-cone` as "x y yaw" for a test to read.
test("the map shows the camera with a view cone that turns with the camera", async ({
	page,
}, testInfo) => {
	await installRegionClock(page);
	await page.setViewportSize({ width: 1366, height: 768 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page.goto("/?region=1");
	const game = page.locator("canvas[data-ready=true]");
	await expect(game).toBeFocused();
	await stepRegionClock(page, 500);

	const map = page.getByRole("dialog", { name: "Carte du Broad" });
	const picture = map.locator("canvas");
	const cone = async () => {
		const [x, y, yaw] = ((await picture.getAttribute("data-camera-cone")) ?? "")
			.split(" ")
			.map(Number);
		return { x: x ?? Number.NaN, y: y ?? Number.NaN, yaw: yaw ?? Number.NaN };
	};
	/** The yaw the game itself reports for the camera, folded to the range of an arc tangent. */
	const gameYaw = async () => {
		const raw = JSON.parse(
			(await game.getAttribute("data-camera")) ?? "{}",
		) as {
			yaw: number;
		};
		return Math.atan2(Math.sin(raw.yaw), Math.cos(raw.yaw));
	};
	const turnDifference = (a: number, b: number) =>
		Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

	await page.keyboard.press("m");
	await expect(map).toBeVisible();
	await expect(picture).toHaveAttribute("data-terrain", "ready", {
		timeout: 60_000,
	});
	await expect(map).toContainText("Vue de la caméra");
	await expect(picture).toHaveAttribute("data-camera-cone", /^-?\d+ -?\d+ /);
	const before = await cone();
	// The cone looks where the game's camera looks.
	expect(turnDifference(before.yaw, await gameYaw())).toBeLessThan(0.05);
	const shot = async (name: string) => {
		const body = await page.screenshot();
		await testInfo.attach(name, { body, contentType: "image/png" });
		const folder = process.env.KH_MAP_CAPTURES;
		if (folder) await writeFile(`${folder}/${name}.png`, body);
	};
	await shot("map-camera-before");
	await page.keyboard.press("m");
	await expect(map).toBeHidden();

	// Turn the camera with the middle button, as a player does.
	await page.mouse.move(480, 345);
	await page.mouse.down({ button: "middle" });
	await page.mouse.move(580, 345, { steps: 4 });
	await page.mouse.up({ button: "middle" });
	await stepRegionClock(page, 1500);
	await expect
		.poll(async () => turnDifference(await gameYaw(), before.yaw))
		.toBeGreaterThan(0.4);

	await page.keyboard.press("m");
	await expect(map).toBeVisible();
	await expect
		.poll(async () => turnDifference((await cone()).yaw, before.yaw))
		.toBeGreaterThan(0.4);
	const after = await cone();
	expect(turnDifference(after.yaw, await gameYaw())).toBeLessThan(0.05);
	await shot("map-camera-after");
});
