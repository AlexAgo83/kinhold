import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { expect, test } from "@playwright/test";

const join = "/join?invite=fake-playtest-first-round-invite";
const api = "/api/playtest/";
const origin = "http://localhost:4175";

test.use({
	baseURL: origin,
	channel: "chromium",
	permissions: ["microphone"],
	launchOptions: {
		args: [
			"--use-angle=swiftshader",
			"--enable-unsafe-swiftshader",
			"--use-fake-device-for-media-stream",
		],
	},
});

test("private invite gates the build and telemetry starts only after consent", async ({
	page,
}) => {
	const network: string[] = [];
	const events: string[] = [];
	const violations: string[] = [];
	page.on("console", (message) => {
		if (
			message.type() === "error" &&
			message.text().includes("Content Security Policy")
		)
			violations.push(message.text());
	});
	page.on("request", (request) => {
		const url = new URL(request.url());
		if (url.pathname.startsWith(api))
			network.push(url.pathname.slice(api.length));
		if (url.pathname === `${api}event`)
			events.push(request.postDataJSON().event.name);
	});
	const closed = await page.goto("/");
	expect(closed?.headers()["content-security-policy"]).toContain(
		"default-src 'none'",
	);
	expect(closed?.headers()["strict-transport-security"]).toBe(
		"max-age=31536000",
	);
	await expect(
		page.getByText("The crossing is by invitation.", { exact: false }),
	).toBeVisible();
	await page.goto(join);
	await expect(
		page.getByRole("heading", { name: "Before we cross" }),
	).toBeVisible();
	await page.getByText("Playtest privacy", { exact: true }).click();
	await expect(page.getByText("Stealth detection and its cause")).toBeVisible();
	expect(network).toEqual([]);
	await page.getByRole("button", { name: "Share analytics" }).click();
	await expect(
		page.getByText("Version 0.2.0-playtest.1", { exact: true }),
	).toBeVisible();
	await expect
		.poll(() => events)
		.toEqual(
			expect.arrayContaining([
				"session_start",
				"company_created",
				"region_entered",
				"mod_set",
			]),
		);
	await page.getByRole("button", { name: "Settings" }).click();
	await page.getByRole("button", { name: "Playtest privacy" }).click();
	await page.getByRole("button", { name: "Crash reports only" }).click();
	await page.evaluate(() => window.dispatchEvent(new Event("error")));
	await expect.poll(() => events).toContain("crash");
	await page.getByRole("button", { name: "End the session" }).click();
	expect(events).not.toContain("session_end");
	await expect(
		page.getByRole("heading", { name: "By the last fire" }),
	).toBeVisible();
	expect(violations).toEqual([]);
});

test("consented text and voice retellings reopen after 48 hours without an invite", async ({
	page,
	browser,
}) => {
	const network: string[] = [];
	page.on("request", (request) => {
		const url = new URL(request.url());
		if (url.pathname.startsWith(api))
			network.push(url.pathname.slice(api.length));
	});
	await page.goto(join);
	await page.getByRole("button", { name: "Share neither" }).click();
	await page.getByRole("button", { name: "End the session" }).click();
	await page.getByLabel("Your story").fill("Ilse worked by the fire.");
	await page
		.getByRole("button", { name: "Record a voice note", exact: false })
		.click();
	await expect(page.getByRole("dialog").getByRole("status")).toContainText(
		"Recording.",
	);
	await page.getByRole("button", { name: "Stop recording" }).click();
	await expect(page.getByLabel("Play your voice note")).toBeVisible();
	await page.getByRole("button", { name: "Send my story" }).click();
	await expect(
		page.getByText("Give your permission above", { exact: false }),
	).toBeVisible();
	expect(network).toEqual([]);
	await page
		.getByRole("checkbox", {
			name: "I agree to share this reply",
			exact: false,
		})
		.check();
	await page.getByRole("button", { name: "Send my story" }).click();
	const address = page.getByRole("link", {
		name: "Your private follow-up link",
	});
	await expect(address).toBeVisible();
	const path = await address.getAttribute("href");
	if (!path) throw new Error("Missing follow-up link");
	expect(network).toEqual(["retelling"]);

	const fresh = await browser.newContext();
	try {
		const again = await fresh.newPage();
		await again.goto(new URL(path, origin).href);
		await expect(
			again.getByText("The next question will be here 48 hours", {
				exact: false,
			}),
		).toBeVisible();
		const db = new DatabaseSync(".cache/playtest-preview.sqlite");
		try {
			const link = path.split("/").at(-1) ?? "";
			const row = db
				.prepare(
					"SELECT length(first_voice) AS bytes FROM retellings WHERE link = ?",
				)
				.get(link);
			expect(Number(row?.bytes)).toBeGreaterThan(44);
			db.prepare("UPDATE retellings SET created = ? WHERE link = ?").run(
				Date.now() - 172_800_000,
				link,
			);
		} finally {
			db.close();
		}
		await again.reload();
		await expect(
			again.getByText("Two days later", { exact: false }),
		).toBeVisible();
		await again.getByLabel("Your story").fill("I still remember Ilse.");
		await again
			.getByRole("checkbox", {
				name: "I agree to share this reply",
				exact: false,
			})
			.check();
		await again.getByRole("button", { name: "Send my story" }).click();
		await expect(
			again.getByText("Thank you for leaving a few words", { exact: false }),
		).toBeVisible();
		await again.reload();
		await expect(
			again.getByText("Thank you for leaving a few words", { exact: false }),
		).toBeVisible();
	} finally {
		await fresh.close();
	}
});

test("playtest consent and retelling fit light and dark layouts", async ({
	browser,
}) => {
	const screenshots = process.env.PLAYTEST_SCREENSHOTS === "1";
	if (screenshots) mkdirSync(".jarvis-artifacts", { recursive: true });
	for (const [size, width, height] of [
		["mobile", 375, 812],
		["desktop", 1440, 900],
	] as const) {
		for (const colorScheme of ["light", "dark"] as const) {
			const context = await browser.newContext({
				viewport: { width, height },
				colorScheme,
				locale: colorScheme === "dark" ? "fr-FR" : "en-US",
				baseURL: origin,
			});
			const page = await context.newPage();
			try {
				await page.goto(join);
				const dialog = page.getByRole("dialog");
				await expect(dialog).toBeVisible();
				const bounds = await dialog.boundingBox();
				expect(bounds).toBeTruthy();
				if (bounds) {
					expect(bounds.x).toBeGreaterThanOrEqual(0);
					expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
				}
				if (screenshots)
					await page.screenshot({
						path: `.jarvis-artifacts/consent-${size}-${colorScheme}.png`,
						animations: "disabled",
					});
				await dialog.getByRole("button").last().click();
				await page
					.getByRole("button", { name: /End the session|Terminer la session/ })
					.click();
				await expect(dialog.getByRole("textbox")).toBeVisible();
				if (screenshots)
					await page.screenshot({
						path: `.jarvis-artifacts/retelling-${size}-${colorScheme}.png`,
						animations: "disabled",
					});
			} finally {
				await context.close();
			}
		}
	}
});
