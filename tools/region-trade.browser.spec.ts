import { expect as assertion, test } from "@playwright/test";
import {
	capturesPageTheme,
	captureTheme,
	setPageTheme,
} from "./capture-themes.mjs";
import { installRegionClock, setLowQuality } from "./region-browser-settings";

// Like the other region specs: the region loads cold under SwiftShader, well past the 5 s assertion default.
test.describe.configure({ timeout: 180_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({
	locale: "fr-CA",
	viewport: { width: 1366, height: 768 },
	reducedMotion: "reduce",
	colorScheme: "light",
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
	await installRegionClock(page, { companions: true });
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
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	await expect(page.locator("[data-member]")).toHaveCount(3);
	const company = async (): Promise<Member[]> =>
		JSON.parse((await canvas.getAttribute("data-player")) ?? "null").company;
	const [, other] = await company();
	if (!other) throw new Error("Missing the second member");
	const partner = await page
		.locator("[data-member]")
		.nth(1)
		.getAttribute("aria-label");

	// A right click on the other member, standing within 2 m, opens the two bags side by side.
	await page.mouse.click(other.marker.x, other.marker.y, { button: "right" });
	const panel = page.locator(".kf-loot:not([hidden])");
	const capture = (screen: string, theme: "parchment" | "dusk") =>
		captureTheme(page, theme, {
			path: `.jarvis-artifacts/trade-${screen}-${theme}-1366x768.png`,
			animations: "disabled",
		});
	// Roster numbers use the same light ink on the dark chip in both themes.
	const expectRosterColour = () =>
		expect(page.locator(".kf-company__number").first()).toHaveCSS(
			"color",
			"rgb(243, 234, 216)",
		);

	// Bag contents, transfer and weight accounting are independent of the UI theme.
	await expect(panel).toHaveCount(1);
	// The hint under the window would be covered: it waits until the window closes.
	const hint = page.locator(".kf-region-hint");
	await expect(hint).toBeHidden();
	const mine = panel.getByRole("group", { name: "Maëlle" });
	const theirs = panel.locator('[data-side="box"] .kf-loot__grid');
	const load = (side: string) =>
		panel.locator(`[data-side="${side}"] .kf-loot__side-head span`);
	await expect(panel.getByRole("heading", { name: "Échange" })).toBeVisible();
	await expect(panel.getByRole("group", { name: partner ?? "" })).toBeVisible();
	await expect(panel.getByRole("button", { name: /Fermer/ })).toContainText(
		"Échap",
	);
	await expect(panel.locator(".kf-loot__gauge")).toHaveCount(2);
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
	await expectRosterColour();
	await capture("open", "parchment");
	await setPageTheme(page, "dusk");
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
	await expect(panel).toBeVisible();
	await expectRosterColour();
	await capture("open", "dusk");
	await setPageTheme(page, "parchment");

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
	await capture("moved", "parchment");
	if (capturesPageTheme("dusk")) {
		await setPageTheme(page, "dusk");
		await capture("moved", "dusk");
		await setPageTheme(page, "parchment");
	}

	// A click sends an item back across; Escape closes the window.
	await theirs.getByRole("button", { name: "Rations" }).click();
	await expect(mine.locator("[data-item]")).toHaveCount(kept);
	await page.keyboard.press("Escape");
	await expect(panel).toHaveCount(0);
	await expect(hint).toBeVisible();
	expect(errors).toEqual([]);
});
