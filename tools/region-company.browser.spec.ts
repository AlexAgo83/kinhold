import { expect as assertion, type Locator, test } from "@playwright/test";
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

	// Real input: an ally that is not the selected member offers a trade; then click it and right-click the ground beside it.
	await page.mouse.move(second.marker.x, second.marker.y);
	await expect(canvas).toHaveAttribute("data-hover", "member-1");
	await expect(canvas).toHaveAttribute("data-cursor", "trade");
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

test("a new game starts with the player and two companions drawn in the creator", async ({
	page,
}) => {
	await installRegionClock(page, { companions: true });
	// The creator shows the group only when a new game is set to start with three.
	await page.addInitScript(() =>
		localStorage.setItem("kinfall.settings", '{"startWithThree":true}'),
	);
	await page.setViewportSize({ width: 1366, height: 768 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page
		.getByRole("link", { name: "Nouvelle partie", exact: true })
		.click();
	const name = page.getByRole("textbox", { name: "Nom", exact: true });
	await expect(name).toBeFocused();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText("Maëlle");
	await expect(page.locator(".kf-loading")).toBeHidden();

	// One tab per member over the preview; the player's is open first.
	const tabs = page.getByRole("tablist", { name: "Groupe" }).getByRole("tab");
	await expect(tabs).toHaveCount(3);
	await expect(tabs.nth(0)).toContainText("Maëlle");
	await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
	// No companion shares the player's name.
	await expect(tabs.filter({ hasText: "Maëlle" })).toHaveCount(1);
	const companion = ((await tabs.nth(1).innerText()) ?? "").split("\n")[0];
	await page.mouse.click(...(await centre(tabs.nth(1))));
	await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
	await expect(name).toHaveValue(companion ?? "");
	// A companion is edited like the player's character.
	await name.fill("Aubrac");
	await expect(tabs.nth(1)).toContainText("Aubrac");
	await page.mouse.click(...(await centre(tabs.nth(0))));
	await expect(name).toHaveValue("Maëlle");
	await page.screenshot({
		path: ".jarvis-artifacts/creator-group-1366x768.png",
	});

	await page.getByRole("button", { name: "Commencer la partie" }).click();
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	// The roster lists the three in order, and the edited name made it into the game.
	const tiles = page.locator("[data-member]");
	await expect(tiles).toHaveCount(3);
	await expect(tiles.nth(0)).toHaveAttribute("aria-label", "Maëlle");
	await expect(tiles.nth(1)).toHaveAttribute("aria-label", "Aubrac");
	// Follow mode puts the camera on the group: the three figures stand side by side.
	await page.keyboard.press("f");
	await stepRegionClock(page, 1000);
	await page.screenshot({
		path: ".jarvis-artifacts/group-in-game-1366x768.png",
	});
});

test("an old save of one character loads with two generated companions beside them", async ({
	page,
}) => {
	await installRegionClock(page);
	await page.addInitScript(() => {
		if (localStorage.getItem("kinfall.saves")) return;
		localStorage.setItem(
			"kinfall.saves",
			JSON.stringify([
				{
					id: "alone",
					save: {
						version: 3,
						scene: "region",
						region: "thistlewake",
						day: 1,
						hour: 10,
						company: [
							{ character: null, position: { x: 1030, y: 1030 }, heading: 0 },
						],
						selected: 0,
					},
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	});
	await page.setViewportSize({ width: 960, height: 650 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page.goto("/?region=1&load=1&slot=alone");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	await expect(page.locator("[data-member]")).toHaveCount(3);
	const company = JSON.parse(
		(await canvas.getAttribute("data-player")) ?? "null",
	).company as Member[];
	const [leader, ...others] = company;
	expect(others).toHaveLength(2);
	for (const other of others)
		expect(
			Math.hypot(
				other.position.x - (leader?.position.x ?? 0),
				other.position.y - (leader?.position.y ?? 0),
			),
		).toBeLessThan(3);
});

test("selects the whole group with Ctrl+A and sends every member with one order", async ({
	page,
}) => {
	await installRegionClock(page);
	await page.addInitScript(() => {
		if (localStorage.getItem("kinfall.saves")) return;
		localStorage.setItem(
			"kinfall.saves",
			JSON.stringify([
				{
					id: "alone",
					save: {
						version: 3,
						scene: "region",
						region: "thistlewake",
						day: 1,
						hour: 10,
						company: [
							{ character: null, position: { x: 1030, y: 1030 }, heading: 0 },
						],
						selected: 0,
					},
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	});
	await page.setViewportSize({ width: 1366, height: 768 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page.goto("/?region=1&load=1&slot=alone");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	const tiles = page.locator("[data-member]");
	await expect(tiles).toHaveCount(3);
	const company = async (): Promise<Member[]> =>
		JSON.parse((await canvas.getAttribute("data-player")) ?? "null").company;
	const before = await company();
	const first = before[0];
	if (!first) return;

	// One member selected: an order moves only them.
	await page.mouse.click(first.marker.x, first.marker.y);
	await expect(tiles.nth(0)).toHaveAttribute("aria-pressed", "true");
	await page.keyboard.press("2");
	await expect(tiles.nth(1)).toHaveAttribute("aria-pressed", "true");
	await expect(tiles.nth(0)).toHaveAttribute("aria-pressed", "false");

	// Ctrl+A selects the whole group, and a right click sends all three.
	await page.keyboard.press("Control+a");
	for (const index of [0, 1, 2])
		await expect(tiles.nth(index)).toHaveAttribute("aria-pressed", "true");
	// The figures stream in after the scene is ready; give them time to be drawn before the capture.
	await page.waitForTimeout(5000);
	await page.screenshot({
		path: ".jarvis-artifacts/group-selected-1366x768.png",
		animations: "disabled",
	});
	await page.mouse.click(first.marker.x + 20, first.marker.y + 160, {
		button: "right",
	});
	await stepRegionClock(page, 3000);
	await page.screenshot({
		path: ".jarvis-artifacts/group-walking-1366x768.png",
		animations: "disabled",
	});
	await stepRegionClock(page, 24_000);
	const after = await company();
	for (const index of [0, 1, 2])
		expect(
			Math.hypot(
				(after[index]?.position.x ?? 0) - (before[index]?.position.x ?? 0),
				(after[index]?.position.y ?? 0) - (before[index]?.position.y ?? 0),
			),
		).toBeGreaterThan(1);

	// The card counts the group, and the three arrive spread around the point, not on top of each other.
	await expect(page.locator(".kf-base-chip:visible")).toContainText(
		"3 sélectionnés",
	);
	for (const [a, b] of [
		[0, 1],
		[0, 2],
		[1, 2],
	] as const)
		expect(
			Math.hypot(
				(after[a]?.position.x ?? 0) - (after[b]?.position.x ?? 0),
				(after[a]?.position.y ?? 0) - (after[b]?.position.y ?? 0),
			),
		).toBeGreaterThan(1);
	await expect(page.getByText(/arrivée à destination/)).toHaveCount(1);
	await page.screenshot({
		path: ".jarvis-artifacts/group-arrived-1366x768.png",
		animations: "disabled",
	});

	// Clicking one figure narrows the selection back to them; the others keep walking or stand.
	await tiles.nth(1).click();
	await expect(tiles.nth(1)).toHaveAttribute("aria-pressed", "true");
	await expect(tiles.nth(0)).toHaveAttribute("aria-pressed", "false");
	await expect(tiles.nth(2)).toHaveAttribute("aria-pressed", "false");

	// Shift adds a second member to the selection.
	await tiles.nth(2).click({ modifiers: ["Shift"] });
	await expect(tiles.nth(1)).toHaveAttribute("aria-pressed", "true");
	await expect(tiles.nth(2)).toHaveAttribute("aria-pressed", "true");
	await expect(tiles.nth(0)).toHaveAttribute("aria-pressed", "false");

	// The sheet opens on the member the card shows: the third one, not the first.
	await page.keyboard.press("3");
	await page.keyboard.press("i");
	const sheet = page.getByRole("dialog", {
		name: "Fiche de personnage et inventaire",
	});
	await expect(sheet).toBeVisible();
	const names = await tiles.evaluateAll((all) =>
		all.map((tile) => tile.getAttribute("aria-label") ?? ""),
	);
	const name = sheet.locator("h1");
	await expect(name).toHaveText(names[2] ?? "");
	// Tab steps on through the company and wraps, Shift+Tab steps back.
	await page.keyboard.press("Tab");
	await expect(name).toHaveText(names[0] ?? "");
	await page.keyboard.press("Shift+Tab");
	await expect(name).toHaveText(names[2] ?? "");
	// The roster stays in view below the window, and a click on a tile shows that member.
	await expect(tiles.nth(1)).toBeInViewport({ ratio: 1 });
	const [x, y] = await centre(tiles.nth(1));
	await page.mouse.click(x, y);
	await expect(name).toHaveText(names[1] ?? "");
});

async function centre(locator: Locator): Promise<[number, number]> {
	const box = await locator.boundingBox();
	if (!box) throw new Error("Missing tab bounds");
	return [box.x + box.width / 2, box.y + box.height / 2];
}
