import { expect as assertion, type Page, test } from "@playwright/test";
import {
	installRegionClock,
	loadFirstSave,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";

// Each shard enters the region cold under SwiftShader: give every walk, save and turn of the camera the same room.
test.describe.configure({ timeout: 180_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({ locale: "fr-CA" });

type Point = { x: number; y: number };
type Player = {
	position: Point;
	heading: number;
	marker: Point;
	destination?: Point;
};
type Camera = { target: Point; yaw: number; distance: number };

async function setRegionGraphics(page: Page, minimumResolution: boolean) {
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings, minimumResolution);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
}

async function enterRegion(page: Page, minimumResolution = false) {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.setViewportSize({ width: 960, height: 650 });
	await installRegionClock(page);
	await page.goto("/");
	await setRegionGraphics(page, minimumResolution);
	await page
		.getByRole("link", { name: "Nouvelle partie", exact: true })
		.click();
	await page.getByRole("textbox", { name: "Nom", exact: true }).fill("Avel");
	await page.getByRole("button", { name: "Commencer la partie" }).click();
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	const readPlayer = async (): Promise<Player> =>
		JSON.parse((await canvas.getAttribute("data-player")) ?? "null");
	const readCamera = async (): Promise<Camera> =>
		JSON.parse((await canvas.getAttribute("data-camera")) ?? "null");
	const { position, marker } = await readPlayer();
	return {
		errors,
		readPlayer,
		readCamera,
		position,
		marker,
		destinationClick: { x: marker.x + 62, y: marker.y + 15 },
		portrait: page.locator("button.kf-base-chip"),
		stance: page.getByRole("button", { name: /^Marche/ }),
		resume: page.getByRole("button", { name: "Reprendre", exact: true }),
	};
}

// Select the character, pause, and give a move order with a right click on the ground.
async function orderMove(
	page: Page,
	region: Awaited<ReturnType<typeof enterRegion>>,
) {
	const { readPlayer, marker, destinationClick, portrait, resume } = region;
	await page.mouse.click(marker.x, marker.y);
	await expect(portrait).toHaveAttribute("aria-pressed", "true");
	await page.keyboard.press("Space");
	await expect(resume).toBeVisible();
	await page.mouse.click(destinationClick.x, destinationClick.y, {
		button: "right",
	});
	await expect.poll(async () => (await readPlayer()).destination).toBeDefined();
	const destination = (await readPlayer()).destination;
	if (!destination) throw new Error("Missing move destination");
	return destination;
}

test("selects the character and orders a move while paused in Thistlewake", async ({
	page,
}) => {
	const region = await enterRegion(page);
	const { readPlayer, position, destinationClick, portrait, stance } = region;
	await expect(portrait).toHaveAttribute("aria-pressed", "false");
	await expect(stance).toBeDisabled();
	// Nobody selected: a right click orders nothing.
	await page.mouse.click(destinationClick.x, destinationClick.y, {
		button: "right",
	});
	expect((await readPlayer()).destination).toBeUndefined();
	const destination = await orderMove(page, region);
	expect(
		Math.hypot(destination.x - position.x, destination.y - position.y),
	).toBeGreaterThan(0.5);
	// Paused: the order waits.
	expect((await readPlayer()).position).toEqual(position);
	expect(region.errors).toEqual([]);
});

test("steers the camera with the arrows, the middle button and the wheel in Thistlewake", async ({
	page,
}) => {
	const { errors, readCamera, readPlayer, position } = await enterRegion(page);
	const initialCamera = await readCamera();
	await page.keyboard.down("ArrowRight");
	try {
		await expect
			.poll(async () => {
				const { target } = await readCamera();
				return Math.hypot(
					target.x - initialCamera.target.x,
					target.y - initialCamera.target.y,
				);
			})
			.toBeGreaterThan(0.6);
	} finally {
		await page.keyboard.up("ArrowRight");
	}
	await page.mouse.move(480, 345);
	await page.mouse.down({ button: "middle" });
	await page.mouse.move(550, 345, { steps: 3 });
	await page.mouse.up({ button: "middle" });
	await expect
		.poll(async () => Math.abs((await readCamera()).yaw - initialCamera.yaw))
		.toBeGreaterThan(0.2);
	await page.mouse.wheel(0, -320);
	await expect
		.poll(async () => (await readCamera()).distance)
		.toBeLessThan(initialCamera.distance - 1);
	// The camera moves alone: the character stays put.
	expect((await readPlayer()).position).toEqual(position);
	expect(errors).toEqual([]);
});

test("walks to the ordered spot, recentres the camera and takes a right-click order in Thistlewake", async ({
	page,
}) => {
	const region = await enterRegion(page, true);
	const { readPlayer, readCamera, position, resume } = region;
	const destination = await orderMove(page, region);
	await page.keyboard.press("Space");
	await expect(resume).toBeHidden();
	await stepRegionClock(page, 15_000);
	expect(
		Math.hypot(destination.x - position.x, destination.y - position.y),
	).toBeGreaterThan(0.1);
	await expect
		.poll(async () => {
			const { position, destination } = await readPlayer();
			return { position, destination };
		})
		.toEqual({ position: destination, destination: undefined });

	// Keep the next order pending until its destination can be read from a frame.
	await page.keyboard.press("Space");
	await expect(resume).toBeVisible();
	await page.keyboard.press("Home");
	await expect
		.poll(async () => (await readCamera()).target)
		.toEqual(destination);
	const currentMarker = (await readPlayer()).marker;
	await page.mouse.click(currentMarker.x - 55, currentMarker.y + 20, {
		button: "right",
	});
	await expect.poll(async () => (await readPlayer()).destination).toBeDefined();
	expect(region.errors).toEqual([]);
});

test("saves and reloads a moved character and keeps region settings", async ({
	page,
}) => {
	const region = await enterRegion(page);
	const { readPlayer, marker, position, destinationClick, errors } = region;
	const canvas = page.locator("canvas[data-ready=true]");
	const initialHeading = (await readPlayer()).heading;
	const clock = page.locator(".kf-base-clock");
	await expect(clock).toHaveAttribute("data-hour", "10");
	await stepRegionClock(page, 60_000);
	await expect(clock).toHaveAttribute("data-hour", "11");
	await page.mouse.click(marker.x, marker.y);
	await expect(region.portrait).toHaveAttribute("aria-pressed", "true");
	await page.mouse.click(destinationClick.x, destinationClick.y, {
		button: "right",
	});
	await expect.poll(async () => (await readPlayer()).destination).toBeDefined();
	await stepRegionClock(page, 3_000);
	await expect
		.poll(async () => {
			const { position: current } = await readPlayer();
			return Math.hypot(current.x - position.x, current.y - position.y);
		})
		.toBeGreaterThan(0.75);
	await page.keyboard.press("Space");
	await expect(region.resume).toBeVisible();
	const saved = await readPlayer();
	expect(saved.heading).not.toBe(initialHeading);
	// Save and settings live in the pause dialog behind the Menu button.
	await page.getByRole("button", { name: /^Menu/ }).click();
	const pause = page.locator(".kf-pause[open]");
	await pause.getByRole("button", { name: "Sauvegarder", exact: true }).click();
	await expect(
		pause.getByText("Partie sauvegardée", { exact: true }),
	).toBeVisible();

	const width = Number(await canvas.getAttribute("width"));
	const openSettings = page.getByRole("button", {
		name: "Réglages",
		exact: true,
	});
	await openSettings.click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	const advanced = settings.getByText("Graphismes avancés", { exact: true });
	await advanced.click();
	const resolution = settings.getByLabel("Échelle de résolution");
	await resolution.press("Home");
	await expect(resolution).toHaveValue("0.5");
	await expect
		.poll(async () => Number(await canvas.getAttribute("width")))
		.toBeLessThan(width);
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page.keyboard.press("Escape");
	await expect(pause).toBeHidden();

	await expect(canvas).toBeFocused();
	// Escape now opens the pause menu; quitting from it returns home, confirming if progress is unsaved.
	await page.keyboard.press("Escape");
	await page.getByRole("button", { name: "Quitter vers l’accueil" }).click();
	const discard = page.getByRole("button", {
		name: "Quitter sans sauvegarder",
	});
	if (await discard.isVisible()) await discard.click();
	await expect(page).toHaveURL("/");
	await page.reload();
	await openSettings.click();
	await advanced.click();
	await expect(resolution).toHaveValue("0.5");
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page.getByRole("button", { name: /^Charger une partie/ }).click();
	const load = page
		.getByRole("dialog", { name: "Charger une partie" })
		.locator(".kf-save-card");
	const savedClock = load.locator(".kf-save-card__clock");
	await expect(savedClock).toHaveAttribute("data-day", "1");
	await expect(savedClock).toHaveAttribute("data-hour", "11");
	// A click opens the card's actions; the Charger link starts the game.
	await load.click();
	await page
		.getByRole("dialog", { name: "Charger une partie" })
		.getByRole("link", { name: "Charger", exact: true })
		.click();
	await expect(page).toHaveURL(/\?region=1&load=1&slot=.+$/);
	await expect(canvas).toBeFocused();
	const restored = await readPlayer();
	expect(
		Math.hypot(
			restored.position.x - saved.position.x,
			restored.position.y - saved.position.y,
		),
	).toBeLessThanOrEqual(0.5);
	expect(restored.heading).toBe(saved.heading);
	await expect(clock).toHaveAttribute("data-day", "1");
	await expect(clock).toHaveAttribute("data-hour", "11");
	await expect(region.portrait.filter({ hasText: /Avel/ })).toBeVisible();
	expect(errors).toEqual([]);
});

async function openRegionSave(
	page: Page,
	position: Point,
	minimumResolution = false,
) {
	await page.setViewportSize({ width: 800, height: 600 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.addInitScript((start) => {
		localStorage.setItem(
			"kinfall.save",
			JSON.stringify({
				version: 2,
				scene: "region",
				region: "thistlewake",
				position: start,
				heading: 0,
				day: 1,
				hour: 10,
				character: null,
			}),
		);
	}, position);
	await installRegionClock(page);
	await page.goto("/");
	await setRegionGraphics(page, minimumResolution);
	await loadFirstSave(page);
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	return canvas;
}

test("streams a nearby tile as the player walks within reach", async ({
	page,
}) => {
	// At x = 1,572 the eastern tile at x = 3,072 enters the 1,500 m load radius.
	// Use a save just west of that line so the smoke test can walk at normal speed.
	const start = { x: 1571.7, y: 1018 };
	const canvas = await openRegionSave(page, start, true);
	const player = async (): Promise<Player> =>
		JSON.parse((await canvas.getAttribute("data-player")) ?? "null");
	const tileIds = async () =>
		(await canvas.getAttribute("data-detail-tile-ids"))?.split(" ");
	// Detail tiles arrive across frames after the first ground draw. Use the test's overall timeout.
	await expect.poll(tileIds).toContain("2:0");
	expect((await player()).position).toEqual(start);
	expect(await tileIds()).not.toContain("3:0");
	await canvas.evaluate((element) => {
		const maximum = () => {
			element.dataset.observedTilePeak = String(
				Math.max(
					Number(element.dataset.observedTilePeak ?? 0),
					Number(element.dataset.detailTiles),
				),
			);
		};
		maximum();
		new MutationObserver(maximum).observe(element, {
			attributes: true,
			attributeFilter: ["data-detail-tiles"],
		});
	});
	const { marker } = await player();
	await page.mouse.click(marker.x, marker.y);
	await expect(page.locator("button.kf-base-chip")).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await page.mouse.click(marker.x, marker.y - 100, { button: "right" });
	await expect
		.poll(async () => (await player()).destination?.x)
		.toBeGreaterThan(1572);
	await stepRegionClock(page, 3_000);
	await expect
		.poll(async () => (await player()).position.x)
		.toBeGreaterThan(1572);
	await expect.poll(tileIds).toContain("3:0");
	expect(
		Number(await canvas.getAttribute("data-observed-tile-peak")),
	).toBeLessThanOrEqual(16);
});

test("shows land beyond Thistlewake in the four cardinal views", async ({
	page,
}, testInfo) => {
	const canvas = await openRegionSave(page, { x: 4088, y: 4088 }, true);
	const camera = async (): Promise<Camera & { pitch: number }> =>
		JSON.parse((await canvas.getAttribute("data-camera")) ?? "null");
	const orbit = async (x: number, y: number) => {
		await page.mouse.move(400, 290);
		await page.mouse.down({ button: "middle" });
		await page.mouse.move(400 + x, 290 + y);
		await page.mouse.up({ button: "middle" });
	};
	const capture = async (name: string) => {
		async function sample() {
			return canvas.evaluate(async (element) => {
				if (!(element instanceof HTMLCanvasElement))
					throw new Error("Missing region canvas");
				const { width, height } = element;
				const sample = document.createElement("canvas");
				sample.width = Math.round(width * 0.4);
				sample.height = Math.round(height * 0.17);
				const surface = sample.getContext("2d");
				if (!surface) throw new Error("Cannot read the horizon sample");
				// data-camera is written after drawing, before WebGL can clear the buffer.
				await new Promise<void>((resolve) => {
					const observer = new MutationObserver(() => {
						observer.disconnect();
						surface.drawImage(
							element,
							-Math.round(width * 0.3),
							-Math.round(height * 0.64),
						);
						resolve();
					});
					observer.observe(element, { attributeFilter: ["data-camera"] });
				});
				const { data } = surface.getImageData(
					0,
					0,
					sample.width,
					sample.height,
				);
				let land = 0;
				for (let i = 0; i < data.length; i += 4) {
					if ((data[i + 1] ?? 0) > (data[i + 2] ?? 0) + 10) land++;
				}
				return { ground: land / (data.length / 4), png: sample.toDataURL() };
			});
		}
		let png = "";
		try {
			// A newly visible patch can still be waiting for its textures.
			await expect
				.poll(
					async () => {
						const frame = await sample();
						png = frame.png;
						return frame.ground;
					},
					{ message: name },
				)
				.toBeGreaterThan(0.65);
		} finally {
			if (png)
				await testInfo.attach(name, {
					body: Buffer.from(
						png.slice("data:image/png;base64,".length),
						"base64",
					),
					contentType: "image/png",
				});
		}
	};
	await page.mouse.move(400, 290);
	await page.mouse.wheel(0, 1600);
	await expect.poll(async () => (await camera()).distance).toBe(120);
	const player = async (): Promise<Player> =>
		JSON.parse((await canvas.getAttribute("data-player")) ?? "null");
	const { marker } = await player();
	await page.mouse.click(marker.x, marker.y);
	await page.keyboard.press("Space");
	// Ground ahead of the leader, below the HUD bar that now spans y 145 to 192 (a click at y 180 hit its Menu button).
	await page.mouse.click(400, 235, { button: "right" });
	await expect
		.poll(async () => (await player()).destination?.x)
		.toBeGreaterThan(4096);
	// The free camera is the default: C switches to the strategic view, whose zoom sets the tilt.
	await page.keyboard.press("KeyC");
	await expect
		.poll(async () => (await camera()).pitch)
		.toBeCloseTo(75 * (Math.PI / 180), 2);
	for (const [index, cardinal] of [
		"east",
		"north",
		"west",
		"south",
	].entries()) {
		if (index) {
			await orbit(196, 0);
			await expect
				.poll(async () => (await camera()).yaw)
				.toBeCloseTo(Math.PI / 2 + index * 196 * 0.008, 2);
		}
		await capture(`strategic-${cardinal}`);
	}
	await page.keyboard.press("KeyC");
	// Back in the free camera, lower the pitch from the far strategic view to a near-horizontal one.
	await orbit(0, -250);
	await expect.poll(async () => (await camera()).pitch).toBeLessThan(0.1);
	for (const [index, cardinal] of [
		"south",
		"east",
		"north",
		"west",
	].entries()) {
		if (index) {
			await orbit(196, 0);
			await expect
				.poll(async () => (await camera()).yaw)
				.toBeCloseTo(Math.PI / 2 + (3 + index) * 196 * 0.008, 2);
		}
		await capture(`free-${cardinal}`);
	}
	// M opens the map of the Broad (a dialog; the camera stays where it is); Escape closes it.
	const map = page.getByRole("dialog", { name: "Carte du Broad" });
	await page.keyboard.press("KeyM");
	await expect(map).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(map).toBeHidden();
	await expect.poll(async () => (await camera()).distance).toBeLessThan(130);
});

test("shows the river between distinct banks after zooming out in Thistlewake", async ({
	page,
}) => {
	const canvas = await openRegionSave(page, { x: 1084, y: 1032 });
	const camera = async (): Promise<Camera> =>
		JSON.parse((await canvas.getAttribute("data-camera")) ?? "null");
	await page.keyboard.down("ArrowLeft");
	try {
		await expect.poll(async () => (await camera()).target.y).toBeLessThan(1031);
	} finally {
		await page.keyboard.up("ArrowLeft");
	}
	await page.keyboard.press("Home");
	await expect
		.poll(async () => (await camera()).target)
		.toEqual({ x: 1084, y: 1032 });
	await page.mouse.move(400, 300);
	// The camera starts closer than it did, so the zoom-out runs to the far limit.
	await page.mouse.wheel(0, 1600);
	await expect.poll(async () => (await camera()).distance).toBeGreaterThan(90);
	const shoreline = async () => {
		const png = await canvas.screenshot();
		return page.evaluate(
			async (data) => {
				const image = await createImageBitmap(await (await fetch(data)).blob());
				const surface = new OffscreenCanvas(
					image.width,
					image.height,
				).getContext("2d");
				if (!surface) throw new Error("Cannot read the river screenshot");
				surface.drawImage(image, 0, 0);
				const { data: pixels } = surface.getImageData(
					Math.round(image.width * 0.25),
					Math.round(image.height * 0.28),
					Math.round(image.width * 0.5),
					Math.round(image.height * 0.45),
				);
				image.close();
				let water = 0;
				let land = 0;
				let unlit = 0;
				for (let i = 0; i < pixels.length; i += 4) {
					const r = pixels[i] ?? 0;
					const g = pixels[i + 1] ?? 0;
					const b = pixels[i + 2] ?? 0;
					if (b > r + 18 && g > r + 21) water++;
					if (g > b + 12 && r > b + 8) land++;
					if (Math.max(r, g, b) < 12) unlit++;
				}
				return {
					water: (water * 4) / pixels.length,
					land: (land * 4) / pixels.length,
					unlit: (unlit * 4) / pixels.length,
				};
			},
			`data:image/png;base64,${png.toString("base64")}`,
		);
	};
	await expect
		.poll(async () => (await shoreline()).water)
		.toBeGreaterThan(0.035);
	const view = await shoreline();
	expect(view.land).toBeGreaterThan(0.4);
	expect(view.unlit).toBeLessThan(0.015);
});

test("holding Shift doubles the keyboard pan speed of the camera", async ({
	page,
}) => {
	const { errors, readCamera } = await enterRegion(page);
	const travelled = async (shift: boolean) => {
		if (shift) await page.keyboard.down("Shift");
		await page.keyboard.down("ArrowRight");
		try {
			// Let the ease in settle, then measure one second of steady panning.
			await page.waitForTimeout(500);
			const from = (await readCamera()).target;
			await page.waitForTimeout(1_000);
			const to = (await readCamera()).target;
			return Math.hypot(to.x - from.x, to.y - from.y);
		} finally {
			await page.keyboard.up("ArrowRight");
			if (shift) await page.keyboard.up("Shift");
			await page.waitForTimeout(400);
		}
	};
	// The first second after the load is slow while the ground streams in: one unmeasured run, then the pair
	// around the fast run, so a change of frame rate shows up on both sides.
	await travelled(false);
	const before = await travelled(false);
	const fast = await travelled(true);
	const after = await travelled(false);
	const slow = (before + after) / 2;
	// The numbers go in the report: metres in one steady second, then the ratio.
	console.log(
		`CHECK shift pan: ${before.toFixed(2)} and ${after.toFixed(2)} m, with Shift ${fast.toFixed(2)} m, ratio ${(fast / slow).toFixed(2)}`,
	);
	expect(slow).toBeGreaterThan(0.5);
	expect(fast / slow).toBeGreaterThan(1.6);
	expect(fast / slow).toBeLessThan(2.4);
	expect(errors).toEqual([]);
});
