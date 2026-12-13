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
	await installRegionClock(page, { atStart: true });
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
	const stage = map.locator(".kf-world-map__stage");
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

	// Face north at Thistlewake Ford by using the game's compass button.
	const player = JSON.parse((await game.getAttribute("data-player")) ?? "{}");
	expect(player.position).toEqual({ x: 1030, y: 1030 });
	await page.getByRole("button", { name: "Orienter vers le nord" }).click();
	await expect.poll(gameYaw).toBeCloseTo(0, 2);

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
	expect(before.yaw).toBeCloseTo(0, 2);

	// Zoom out so that both landmarks fall inside the picture.
	const zoomOut = map.getByRole("button", { name: "Dézoomer", exact: true });
	await zoomOut.click();
	await zoomOut.click();
	await expect
		.poll(async () => (await viewOf(stage)).metresPerPixel)
		.toBeGreaterThan(45);

	await expect(picture).toHaveAttribute("data-company-marker", /"x":/);
	await expect(picture).toHaveAttribute(
		"data-place-markers",
		/Marché du Sillon/,
	);
	const company = JSON.parse(
		(await picture.getAttribute("data-company-marker")) ?? "{}",
	) as { x: number; y: number };
	const places = JSON.parse(
		(await picture.getAttribute("data-place-markers")) ?? "[]",
	) as { text: string; px: number; py: number }[];
	// Furrow Market is east of the ford and Lanternfell is north of it.
	const market = places.find(({ text }) => text === "Marché du Sillon");
	const lanternfell = places.find(({ text }) => text === "Lanternfell");
	const { width, height } = await picture.evaluate((canvas) => ({
		width: canvas.clientWidth,
		height: canvas.clientHeight,
	}));
	for (const place of [market, lanternfell]) {
		expect(place?.px).toBeGreaterThan(0);
		expect(place?.px).toBeLessThan(width);
		expect(place?.py).toBeGreaterThan(0);
		expect(place?.py).toBeLessThan(height);
	}
	// East on the right (M-2231).
	expect(market?.px).toBeGreaterThan(company.x);
	expect(lanternfell?.py).toBeLessThan(company.y);
	const shot = async (name: string) => {
		const body = await page.screenshot();
		await testInfo.attach(name, { body, contentType: "image/png" });
		const folder = process.env.KH_MAP_CAPTURES;
		if (folder) await writeFile(`${folder}/${name}.png`, body);
	};
	await shot("map-camera-before");
	if (process.env.KH_MAP_CAPTURES) {
		await expect(page.locator("html")).toHaveAttribute(
			"data-theme",
			"parchment",
		);
		await shot("map-north-1366x768-light");
	}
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

	if (process.env.KH_MAP_CAPTURES) {
		const captureNarrow = async (theme: string) => {
			await page.setViewportSize({ width: 375, height: 812 });
			await expect
				.poll(() =>
					picture.evaluate((canvas: HTMLCanvasElement) => ({
						matchesSize:
							canvas.width ===
							Math.round(canvas.clientWidth * devicePixelRatio),
						fitsViewport: canvas.clientWidth > 200 && canvas.clientWidth < 375,
					})),
				)
				.toEqual({ matchesSize: true, fitsViewport: true });
			await map
				.getByRole("button", { name: "Centrer sur la compagnie" })
				.click();
			for (let step = 0; step < 4; step++) await zoomOut.click();
			await expect
				.poll(async () => (await viewOf(stage)).metresPerPixel)
				.toBeGreaterThan(90);
			await shot(`map-375x812-${theme}`);
		};
		await captureNarrow("light");
		await page.setViewportSize({ width: 1366, height: 768 });
		await page.keyboard.press("m");
		await expect(game).toBeFocused();

		// In the region the automatic theme follows the game hour. Select dusk explicitly for the captures.
		await page.keyboard.press("Escape");
		await page.getByRole("button", { name: "Réglages", exact: true }).click();
		await settings
			.getByRole("button", { name: "Valeur précédente pour Thème" })
			.click();
		await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
		await settings.getByRole("button", { name: "Fermer", exact: true }).click();
		await page.keyboard.press("Escape");
		await expect(game).toBeFocused();
		await page.keyboard.press("m");
		await expect(map).toBeVisible();
		await expect(picture).toHaveAttribute("data-terrain", "ready");
		await shot("map-1366x768-dark");
		await captureNarrow("dark");
	}
});

// The cone stands for the ground the camera sees: a camera raised with the wheel, the same tilt kept, sees farther,
// and a closer map draws the same ground longer. `data-camera-cone` ends with the cone's length in map pixels.
test("the view cone lengthens with a higher camera and a closer map", async ({
	page,
}) => {
	await installRegionClock(page, { atStart: true });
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
	const stage = map.locator(".kf-world-map__stage");
	const picture = map.locator("canvas");
	const cameraZoom = async () =>
		(
			JSON.parse((await game.getAttribute("data-camera")) ?? "{}") as {
				distance: number;
			}
		).distance;
	const coneLength = async () =>
		Number(
			((await picture.getAttribute("data-camera-cone")) ?? "").split(" ")[3],
		);
	const shot = async (name: string) => {
		const folder = process.env.KH_MAP_CAPTURES;
		if (folder)
			await writeFile(`${folder}/${name}.png`, await page.screenshot());
	};
	/** Opens the map on the company at the recentred zoom and reads the cone there, then one zoom step closer. */
	const lengths = async (name: string) => {
		await page.keyboard.press("m");
		await expect(map).toBeVisible();
		await expect(picture).toHaveAttribute("data-terrain", "ready", {
			timeout: 60_000,
		});
		await map.getByRole("button", { name: "Centrer sur la compagnie" }).click();
		await expect
			.poll(async () => (await viewOf(stage)).metresPerPixel)
			.toBeCloseTo(24, 0);
		await expect(picture).toHaveAttribute(
			"data-camera-cone",
			/^-?\d+ -?\d+ \S+ \d+$/,
		);
		const far = await coneLength();
		await map.getByRole("button", { name: "Zoomer", exact: true }).click();
		await expect
			.poll(async () => (await viewOf(stage)).metresPerPixel)
			.toBeLessThan(20);
		await expect.poll(coneLength).toBeGreaterThanOrEqual(far);
		await shot(`map-cone-${name}-light`);
		const near = await coneLength();
		await page.keyboard.press("m");
		await expect(map).toBeHidden();
		return { far, near };
	};

	if (process.env.KH_MAP_CAPTURES)
		// The card that draws the captures, to prove they are not software rendered.
		console.log(
			`CHECK renderer ${await page.evaluate(() => {
				const gl = document.createElement("canvas").getContext("webgl2");
				const info = gl?.getExtension("WEBGL_debug_renderer_info");
				return info
					? gl?.getParameter(info.UNMASKED_RENDERER_WEBGL)
					: "unknown";
			})}`,
		);
	const low = await lengths("low");
	const startZoom = await cameraZoom();
	// Raise the camera with the wheel over the game, as a player does.
	await page.mouse.move(683, 384);
	for (let step = 0; step < 8; step++) await page.mouse.wheel(0, 400);
	await stepRegionClock(page, 1500);
	await expect.poll(cameraZoom).toBeGreaterThan(startZoom * 4);
	const high = await lengths("high");

	expect(high.far).toBeGreaterThan(low.far);
	// Unclamped, one zoom step (1.4 times closer) draws the high camera's ground 1.4 times longer.
	expect(high.near / high.far).toBeGreaterThan(1.3);
	expect(high.near / high.far).toBeLessThan(1.5);

	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, 10_000);
	await expect.poll(cameraZoom).toBeCloseTo(120, 1);
	const baselineLimit = await cameraZoom();
	await page.getByRole("button", { name: /^Menu/ }).click();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	await settings.getByRole("tab", { name: "Contrôles" }).click();
	const zoom = settings.getByRole("slider", { name: "Zoom arrière maximal" });
	await zoom.press("End");
	await expect(zoom).toHaveAttribute("aria-valuetext", "×2,0");
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page.keyboard.press("Escape");
	await expect(game).toBeFocused();
	await page.keyboard.press("c");
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, 10_000);
	await expect.poll(cameraZoom).toBeCloseTo(baselineLimit * 2, 1);
	const extended = await lengths("extended");
	expect(extended.far).toBeGreaterThan(0);
	expect(extended.near).toBeGreaterThanOrEqual(extended.far);
});
