import { expect as assertion, test } from "@playwright/test";
import { startingProfile } from "../src/sim/field-character";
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
type Member = { position: Point; marker: Point & { visible: boolean } };

test("a saved company of two shows both members, orders only the one picked and hands control on at a death", async ({
	page,
}) => {
	await installRegionClock(page);
	// The first member is starving with almost nothing left in the belly: it dies about half a game hour in.
	const dying = startingProfile(10, "thistlewake", "scout");
	dying.needs.hunger = 0;
	dying.health.belly = 2;
	await page.addInitScript((profile) => {
		if (localStorage.getItem("kinfall.saves")) return;
		const member = (x: number) => ({
			character: null,
			position: { x, y: 1030 },
			heading: 0,
		});
		const first = {
			...member(1030),
			sheet: {
				hour: 10,
				profile,
				inventory: { width: 10, height: 6, items: [] },
			},
		};
		const save = {
			version: 3,
			scene: "region",
			region: "thistlewake",
			day: 1,
			hour: 10,
			company: [first, member(1034)],
			selected: 0,
		};
		localStorage.setItem(
			"kinfall.saves",
			JSON.stringify([
				{
					id: "pair",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, dying);
	await page.setViewportSize({ width: 960, height: 650 });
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

	const tiles = page.locator("[data-member]");
	await expect(tiles).toHaveCount(2);
	const before = await company();
	expect(before).toHaveLength(2);
	const second = before[1];
	expect(second?.marker.visible).toBe(true);
	if (!second) return;

	// Real input: click the second figure, then right-click the ground beside it.
	await page.mouse.click(second.marker.x, second.marker.y);
	await expect(tiles.nth(1)).toHaveAttribute("aria-pressed", "true");
	await expect(tiles.nth(0)).toHaveAttribute("aria-pressed", "false");
	await page.mouse.click(second.marker.x + 120, second.marker.y + 40, {
		button: "right",
	});
	await stepRegionClock(page, 4000);
	const after = await company();
	const moved = (index: number) =>
		Math.hypot(
			(after[index]?.position.x ?? 0) - (before[index]?.position.x ?? 0),
			(after[index]?.position.y ?? 0) - (before[index]?.position.y ?? 0),
		);
	expect(moved(1)).toBeGreaterThan(1);
	expect(moved(0)).toBeLessThan(0.01);

	// Key 1 hands control back to the first member's tile.
	await page.keyboard.press("1");
	await expect(tiles.nth(0)).toHaveAttribute("aria-pressed", "true");
	await expect(tiles.nth(1)).toHaveAttribute("aria-pressed", "false");

	// The first member dies: control passes to the living one and the game goes on.
	await stepRegionClock(page, 60_000);
	await expect(page.getByText("a succombé")).toBeVisible();
	await expect(tiles.nth(1)).toHaveAttribute("aria-pressed", "true");
	await expect(tiles.nth(0)).toHaveAttribute("aria-pressed", "false");
	await expect(
		page.getByRole("dialog", { name: "La compagnie a péri" }),
	).toHaveCount(0);
});
