import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

const { version } = JSON.parse(
	readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

test.use({ locale: "fr-CA" });

test("opens on the main screen without console errors", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});

	await page.goto("/");
	await expect(page).toHaveTitle("Kinhold");
	await expect(page.locator("html")).toHaveAttribute("lang", "fr");
	await expect(
		page.getByText(`Version ${version}`, { exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "Studio", exact: true }),
	).toBeVisible();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await expect(settings).toBeVisible();
	await settings.getByLabel("Qualité").selectOption("low");
	await expect(settings.getByLabel("Ombres")).not.toBeChecked();
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page.reload();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	await expect(page.getByRole("dialog").getByLabel("Qualité")).toHaveValue(
		"low",
	);
	expect(errors).toEqual([]);
});

type Point = { x: number; y: number };
type Player = { position: Point; marker: Point; destination?: Point };
type Camera = { target: Point; yaw: number; distance: number };

// Under SwiftShader every action in the region costs seconds: each test below enters it on its own,
// so each part of the player's path has its own budget.
async function enterRegion(page: Page) {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	// Exercise the real low preset so SwiftShader has headroom for pointer input
	// while the browser smoke workers render other scenes.
	await page.setViewportSize({ width: 960, height: 650 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await settings.getByLabel("Qualité").selectOption("low");
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page
		.getByRole("link", { name: "Nouvelle partie", exact: true })
		.click();
	await page.getByRole("textbox", { name: "Nom", exact: true }).fill("Avel");
	await page.getByRole("button", { name: "Commencer la partie" }).click();
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused({ timeout: 65_000 });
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
		portrait: page.getByRole("button", { name: "Avel", exact: true }),
		move: page.getByRole("button", { name: "Avancer", exact: true }),
		resume: page.getByRole("button", { name: "Reprendre", exact: true }),
	};
}

const renderWait = { timeout: 15_000 };

// Select the character, pause, and give a move order with the Move button.
async function orderMove(
	page: Page,
	region: Awaited<ReturnType<typeof enterRegion>>,
) {
	const { readPlayer, marker, destinationClick, portrait, move, resume } =
		region;
	await page.mouse.click(marker.x, marker.y);
	await expect(portrait).toHaveAttribute("aria-pressed", "true");
	await page.keyboard.press("Space");
	await expect(resume).toBeVisible();
	await page.keyboard.press("F1");
	await expect(move).toHaveAttribute("aria-pressed", "true");
	await page.mouse.click(destinationClick.x, destinationClick.y);
	await expect(move).toHaveAttribute("aria-pressed", "false");
	await expect
		.poll(async () => (await readPlayer()).destination, renderWait)
		.toBeDefined();
	const destination = (await readPlayer()).destination;
	if (!destination) throw new Error("Missing move destination");
	return destination;
}

test("selects the character and orders a move while paused in Thistlewake", async ({
	page,
}) => {
	const region = await enterRegion(page);
	const { readPlayer, position, destinationClick, portrait, move } = region;
	await expect(portrait).toHaveAttribute("aria-pressed", "false");
	await expect(move).toBeDisabled();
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
			}, renderWait)
			.toBeGreaterThan(0.6);
	} finally {
		await page.keyboard.up("ArrowRight");
	}
	await page.mouse.move(480, 345);
	await page.mouse.down({ button: "middle" });
	await page.mouse.move(550, 345, { steps: 3 });
	await page.mouse.up({ button: "middle" });
	await expect
		.poll(
			async () => Math.abs((await readCamera()).yaw - initialCamera.yaw),
			renderWait,
		)
		.toBeGreaterThan(0.2);
	await page.mouse.wheel(0, -320);
	await expect
		.poll(async () => (await readCamera()).distance, renderWait)
		.toBeLessThan(initialCamera.distance - 1);
	// The camera moves alone: the character stays put.
	expect((await readPlayer()).position).toEqual(position);
	expect(errors).toEqual([]);
});

test("walks to the ordered spot, recentres the camera and takes a right-click order in Thistlewake", async ({
	page,
}) => {
	const region = await enterRegion(page);
	const { readPlayer, readCamera, position, resume } = region;
	const destination = await orderMove(page, region);
	await page.keyboard.press("Space");
	await expect
		.poll(async () => {
			const player = await readPlayer();
			return (
				player.destination !== undefined &&
				Math.hypot(
					player.position.x - position.x,
					player.position.y - position.y,
				) > 0.1
			);
		}, renderWait)
		.toBe(true);
	await expect(resume).toBeHidden();
	await expect
		.poll(async () => (await readPlayer()).position, { timeout: 30_000 })
		.toEqual(destination);
	await expect
		.poll(async () => (await readPlayer()).destination, renderWait)
		.toBeUndefined();

	await page.keyboard.press("Home");
	await expect
		.poll(async () => (await readCamera()).target, renderWait)
		.toEqual(destination);
	const currentMarker = (await readPlayer()).marker;
	await page.mouse.click(currentMarker.x - 55, currentMarker.y + 20, {
		button: "right",
	});
	await expect
		.poll(async () => (await readPlayer()).destination, renderWait)
		.toBeDefined();
	expect(region.errors).toEqual([]);
});
