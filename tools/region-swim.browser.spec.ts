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

type Point = { x: number; y: number };
type Player = { marker: Point; ford: Point; pose: string; destination?: Point };

test("swims across deep water and treads water when stopped there", async ({
	page,
}) => {
	// The swim starts from the region's start by the river, not the arrival back from it.
	await installRegionClock(page, { atStart: true });
	await page.setViewportSize({ width: 960, height: 650 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page.goto("/?region=1");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	const read = async (): Promise<Player> =>
		JSON.parse((await canvas.getAttribute("data-player")) ?? "null");

	// From the start the river lies ahead: zoom out until its flow line is on screen.
	const viewport = page.viewportSize() ?? { width: 960, height: 650 };
	// Clear of the top bar and the bottom band, so the right-click lands on the water.
	const onScreen = ({ x, y }: Point) =>
		x > 40 && y > 120 && x < viewport.width - 40 && y < viewport.height - 220;
	for (let wheel = 0; wheel < 8 && !onScreen((await read()).ford); wheel++) {
		await page.mouse.move(viewport.width / 2, viewport.height / 2);
		await page.mouse.wheel(0, 400);
		await stepRegionClock(page, 400);
	}
	const start = await read();
	expect(onScreen(start.ford)).toBe(true);

	// Real input: select the character, run, and send it to the middle of the river.
	await page.mouse.click(start.marker.x, start.marker.y);
	await page.keyboard.press("r");
	await page.mouse.click(start.ford.x, start.ford.y, { button: "right" });
	await expect.poll(async () => (await read()).destination).toBeDefined();

	const poses: string[] = [];
	for (let step = 0; step < 40; step++) {
		await stepRegionClock(page, 1000);
		const { pose } = await read();
		if (poses.at(-1) !== pose) poses.push(pose);
		if (pose === "swim") break;
	}
	// Wait here (H) stops it in the water.
	await page.keyboard.press("h");
	await stepRegionClock(page, 1000);
	poses.push((await read()).pose);
	// It runs on the bank, swims once the water passes its hips, then treads water where it stops.
	expect(poses[0]).toBe("run");
	expect(poses).toContain("swim");
	expect(poses.at(-1)).toBe("tread");
});
