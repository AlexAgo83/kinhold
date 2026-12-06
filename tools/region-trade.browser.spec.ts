import { expect as assertion, test } from "@playwright/test";
import { installRegionClock, setLowQuality } from "./region-browser-settings";

// Like the other region specs: the region loads cold under SwiftShader, well past the 5 s assertion default.
test.describe.configure({ timeout: 180_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({
	locale: "fr-CA",
	viewport: { width: 1366, height: 768 },
	reducedMotion: "reduce",
});

type Member = {
	position: { x: number; y: number };
	marker: { x: number; y: number };
};

test("trades items between two members with real input, the weights following", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await installRegionClock(page);
	await page.addInitScript(() => {
		if (localStorage.getItem("kinfall.saves")) return;
		const member = (x: number) => ({
			character: null,
			position: { x, y: 1030 },
			heading: 0,
		});
		localStorage.setItem(
			"kinfall.saves",
			JSON.stringify([
				{
					id: "pair",
					save: {
						version: 3,
						scene: "region",
						region: "thistlewake",
						day: 1,
						hour: 10,
						company: [member(1030), member(1031.6)],
						selected: 0,
					},
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	});
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page.goto("/?region=1&load=1&slot=pair");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	const company = async (): Promise<Member[]> =>
		JSON.parse((await canvas.getAttribute("data-player")) ?? "null").company;
	const [, other] = await company();
	if (!other) throw new Error("Missing the second member");

	// A right click on the other member, standing within 2 m, opens the two bags side by side.
	await page.mouse.click(other.marker.x, other.marker.y, { button: "right" });
	const panel = page.locator(".kf-loot:not([hidden])");
	await expect(panel).toHaveCount(1);
	const mine = panel.getByRole("group", { name: "Mon sac" });
	const theirs = panel.locator('[data-side="box"] .kf-loot__grid');
	const load = (side: string) =>
		panel.locator(`[data-side="${side}"] .kf-loot__side-head span`);
	await expect(load("pack")).toContainText("Charge");
	await expect(load("box")).toContainText("Charge");
	await expect(panel.getByRole("button", { name: /Tout prendre/ })).toHaveCount(
		0,
	);
	const before = [
		await load("pack").textContent(),
		await load("box").textContent(),
	];
	const kept = await mine.locator("[data-item]").count();
	const given = await theirs.locator("[data-item]").count();
	await page.screenshot({
		path: ".jarvis-artifacts/trade-open-1366x768.png",
		animations: "disabled",
	});

	// Drag the rations onto a free row of three cells in their bag.
	const rations = await mine
		.getByRole("button", { name: "Rations" })
		.first()
		.boundingBox();
	const target = await theirs.evaluate((grid) => {
		const taken = new Set<string>();
		for (const item of grid.querySelectorAll<HTMLElement>("[data-item]")) {
			const [row = 1, column = 1, height = 1, width = 1] = (
				item.style.gridArea.match(/\d+/g) ?? []
			).map(Number);
			for (let dy = 0; dy < height; dy++)
				for (let dx = 0; dx < width; dx++)
					taken.add(`${column + dx} / ${row + dy}`);
		}
		const cells = [...grid.querySelectorAll<HTMLElement>(".kf-sheet-cell")];
		const free = cells.find((cell) => {
			const [row = 1, column = 1] = (
				cell.style.gridArea.match(/\d+/g) ?? []
			).map(Number);
			return [0, 1, 2].every(
				(dx) =>
					!taken.has(`${column + dx} / ${row}`) &&
					cells.some((c) =>
						c.style.gridArea.startsWith(`${row} / ${column + dx}`),
					),
			);
		});
		const box = free?.getBoundingClientRect();
		return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
	});
	if (!rations || !target) throw new Error("Missing bag bounds");
	await page.mouse.move(
		rations.x + rations.width / 6,
		rations.y + rations.height / 2,
	);
	await page.mouse.down();
	await page.mouse.move(target.x, target.y, { steps: 6 });
	await page.mouse.up();
	await expect(theirs.locator("[data-item]")).toHaveCount(given + 1);
	await expect(mine.locator("[data-item]")).toHaveCount(kept - 1);
	expect(await load("pack").textContent()).not.toBe(before[0]);
	expect(await load("box").textContent()).not.toBe(before[1]);
	await page.screenshot({
		path: ".jarvis-artifacts/trade-moved-1366x768.png",
		animations: "disabled",
	});

	// A click sends an item back across; Escape closes the window.
	await theirs.getByRole("button", { name: "Rations" }).click();
	await expect(mine.locator("[data-item]")).toHaveCount(kept);
	await page.keyboard.press("Escape");
	await expect(panel).toHaveCount(0);
	expect(errors).toEqual([]);
});
