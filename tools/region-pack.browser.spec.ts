import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";

// A fight on a software renderer: the clock must step on every frame.
test.describe.configure({ timeout: 420_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({
	locale: "fr-CA",
	viewport: { width: 960, height: 650 },
	reducedMotion: "reduce",
});

async function click(page: Page, locator: Locator) {
	const bounds = await locator.boundingBox();
	if (!bounds) throw new Error("Missing control bounds");
	await page.mouse.click(
		bounds.x + bounds.width / 2,
		bounds.y + bounds.height / 2,
	);
}

test("a pack of ditchdogs comes at dusk, bites the company, and the fight ends", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await installRegionClock(page, { companions: true });
	await page.goto("/");
	await click(
		page,
		page.getByRole("button", { name: "Réglages", exact: true }),
	);
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await click(
		page,
		settings.getByRole("button", { name: "Fermer", exact: true }),
	);
	await click(
		page,
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	);
	await expect(page.locator(".kf-loading")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	const journal = page.locator(".kf-hud-journal");
	const states = async () =>
		JSON.parse((await canvas.getAttribute("data-pack")) ?? "[]") as string[];

	// No dogs by day.
	await stepRegionClock(page, 1000);
	expect(await states()).toEqual([]);

	// Dusk: nine and a half game hours on, the pack is out and has seen the company.
	await stepRegionClock(page, 570_000);
	const seen = new Set<string>();
	const note = async () => {
		const text = (await journal.textContent()) ?? "";
		for (const word of [
			"Des chiens des fossés",
			"mordu",
			"abat",
			"meute se disperse",
		])
			if (text.includes(word)) seen.add(word);
	};
	let finished = false;
	for (let step = 0; step < 400 && !finished; step++) {
		await stepRegionClock(page, 1000);
		await note();
		const now = await states();
		if (step % 20 === 0) console.log("PACK", step, now.join());
		// Resolved: the pack is beaten or gone, or it has nobody left to hunt and lurks again.
		finished =
			now.length > 0 &&
			(now.every((state) => state === "dead" || state === "gone") ||
				(step > 20 && now.every((state) => state === "lurk")));
	}
	expect(finished).toBe(true);
	expect([...seen]).toEqual(
		expect.arrayContaining(["Des chiens des fossés", "mordu"]),
	);
	expect(errors).toEqual([]);
});
