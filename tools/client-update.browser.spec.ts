import { once } from "node:events";
import { createReadStream, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import { build } from "vite";
import { setLowQuality } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 0 });
const updateInterval = 30 * 60 * 1000;
const buildBCommit = "b".repeat(40);
const mime: Record<string, string> = {
	".html": "text/html",
	".js": "text/javascript",
	".css": "text/css",
	".json": "application/json",
	".png": "image/png",
	".jpg": "image/jpeg",
	".woff2": "font/woff2",
};

test.use({ locale: "fr-CA", reducedMotion: "reduce", colorScheme: "light" });

async function click(page: Page, target: Locator) {
	await expect(target).toBeVisible();
	await expect(target).toBeEnabled();
	await expect(target).toBeInViewport();
	const bounds = await target.boundingBox();
	if (!bounds) throw new Error("Missing bounds for mouse target");
	await page.mouse.click(
		bounds.x + bounds.width / 2,
		bounds.y + bounds.height / 2,
	);
}

async function prepareDeployment() {
	const next = mkdtempSync(join(tmpdir(), "kinfall-update-"));
	let current = ".cache/browser-dist";
	const server = createServer((request, response) => {
		const path = new URL(request.url ?? "/", "http://localhost").pathname;
		const file = join(current, path === "/" ? "index.html" : path);
		const body = createReadStream(file);
		body.once("error", () => {
			if (!response.headersSent) response.writeHead(404).end();
		});
		body.once("open", () => {
			response.writeHead(200, {
				"Content-Type": mime[extname(file)] ?? "application/octet-stream",
				"Cache-Control": "no-store",
			});
			void pipeline(body, response).catch(() => undefined);
		});
	});
	function close() {
		server.close();
		rmSync(next, { recursive: true, force: true });
	}
	try {
		const original = process.env.RENDER_GIT_COMMIT;
		try {
			process.env.RENDER_GIT_COMMIT = buildBCommit;
			await build({ build: { outDir: next }, logLevel: "error" });
		} finally {
			if (original === undefined) delete process.env.RENDER_GIT_COMMIT;
			else process.env.RENDER_GIT_COMMIT = original;
		}
		const first = JSON.parse(
			readFileSync(".cache/browser-dist/version.json", "utf8"),
		);
		const second = JSON.parse(readFileSync(join(next, "version.json"), "utf8"));
		expect(first.build).not.toBe(second.build);
		server.listen(0, "localhost");
		await once(server, "listening");
		const address = server.address();
		if (!address || typeof address === "string")
			throw new Error("The deployment server has no port");
		return {
			url: `http://localhost:${address.port}`,
			first,
			second,
			publish() {
				current = next;
			},
			close,
		};
	} catch (error) {
		close();
		throw error;
	}
}

async function capture(
	page: Page,
	screen: string,
	width: number,
	theme: string,
) {
	await page.screenshot({
		path: `.jarvis-artifacts/update-${screen}-${width}-${theme}.png`,
		animations: "disabled",
	});
}

test("offers the deployed build and reloads with the save created on the old build", async ({
	context,
	page,
}) => {
	// A second production build and two region loads under software WebGL, on shared CI runners.
	test.slow();
	const deployment = await prepareDeployment();
	try {
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.clock.install();
		await page.goto(deployment.url);
		const version = page.locator(".kf-menu__footer").getByText(/^Version /);
		await expect(version).toHaveText(
			`Version ${deployment.first.version} · ${deployment.first.commit.slice(0, 7)}`,
		);
		await page.waitForFunction(
			() => navigator.serviceWorker.controller?.state === "activated",
		);

		const settingsButton = page.getByRole("button", {
			name: "Réglages",
			exact: true,
		});
		const settings = page.getByRole("dialog", { name: "Réglages" });
		const closeSettings = settings.getByRole("button", { name: "Fermer" });
		await click(page, settingsButton);
		// Nothing here is visual: the helper also drops the resolution and vegetation so both region loads stay cheap.
		await setLowQuality(settings);
		await click(page, closeSettings);
		// Keep the original home document open while the player saves in another tab.
		const openingGame = context.waitForEvent("page");
		const modifier = process.platform === "darwin" ? "Meta" : "Control";
		await page.keyboard.down(modifier);
		await click(
			page,
			page.getByRole("link", { name: "Nouvelle partie", exact: true }),
		);
		await page.keyboard.up(modifier);
		const game = await openingGame;
		await game.setViewportSize({ width: 1120, height: 800 });
		const start = game.getByRole("button", { name: "Commencer la partie" });
		await expect(start).toBeVisible();
		await expect(game.locator(".kf-loading")).toBeHidden();
		await click(game, start);

		await game.setViewportSize({ width: 960, height: 650 });
		const oldCanvas = game.locator("canvas[data-ready=true]");
		await expect(oldCanvas).toBeFocused();
		await game.keyboard.press("Backquote");
		const resume = game.getByRole("button", { name: "Reprendre", exact: true });
		await expect(resume).toBeVisible();
		const clock = game.locator(".kf-base-clock");
		await expect(clock).toHaveText(/^Jour \d+, \d+ h$/);
		const savedTime = (await clock.textContent()) ?? "";
		const menu = game.getByRole("button", { name: /^Menu/ });
		const pause = game.locator(".kf-pause[open]");
		await click(game, menu);
		await click(
			game,
			pause.getByRole("button", { name: "Sauvegarder", exact: true }),
		);
		await expect(
			pause.getByText("Partie sauvegardée", { exact: true }),
		).toBeVisible();
		await game.keyboard.press("Escape");
		await expect(pause).toBeHidden();
		await click(game, resume);

		const message = "Une nouvelle version est disponible";
		const pauseNotice = game.getByText(message, { exact: true });
		const notice = page.getByText(message, { exact: true });
		await expect(notice).toBeHidden();
		deployment.publish();
		await page.clock.fastForward(updateInterval);
		await expect(notice).toBeVisible();
		await expect(version).toHaveText(
			`Version ${deployment.first.version} · ${deployment.first.commit.slice(0, 7)}`,
		);
		await expect(oldCanvas).toBeVisible();
		await expect(pauseNotice).toBeHidden();
		await game.keyboard.press("Backquote");
		await expect(pauseNotice).toBeVisible();

		if (process.env.KINFALL_UPDATE_SCREENSHOTS === "1") {
			const widths = [1440];
			const resize = (target: Page, width: number) =>
				target.setViewportSize({ width, height: 900 });
			const gameSettings = game.getByRole("dialog", { name: "Réglages" });
			for (const theme of ["light", "dark"]) {
				await resize(game, 1440);
				await click(game, menu);
				await click(
					game,
					pause.getByRole("button", { name: "Réglages", exact: true }),
				);
				const nextTheme = gameSettings.getByRole("button", {
					name: "Valeur suivante pour Thème",
				});
				const focused = nextTheme.and(game.locator(":focus"));
				const stops = await gameSettings.locator("button").count();
				for (let tab = 0; tab < stops && !(await focused.count()); tab++)
					await game.keyboard.press("Tab");
				await expect(nextTheme).toBeFocused();
				await game.keyboard.press("Enter");
				await game.keyboard.press("Escape");
				await game.keyboard.press("Escape");
				await expect(pause).toBeHidden();
				await expect(game.locator("html")).toHaveAttribute(
					"data-theme",
					theme === "light" ? "parchment" : "dusk",
				);
				for (const width of widths) {
					await resize(game, width);
					await capture(game, "pause", width, theme);
				}
			}
			for (const width of widths) {
				await resize(page, width);
				await expect(page.locator("html")).toHaveAttribute(
					"data-theme",
					"parchment",
				);
				await capture(page, "home", width, "light");
				await click(
					page,
					page.getByRole("button", { name: "Crépuscule", exact: true }),
				);
				await expect(page.locator("html")).toHaveAttribute(
					"data-theme",
					"dusk",
				);
				await capture(page, "home", width, "dark");
				await click(
					page,
					page.getByRole("button", { name: "Parchemin", exact: true }),
				);
			}
		}

		const apply = page.getByRole("button", {
			name: "Mettre à jour",
			exact: true,
		});
		await click(page, apply);
		await expect(version).toHaveText(
			`Version ${deployment.second.version} · ${buildBCommit.slice(0, 7)}`,
		);
		await expect(notice).toBeHidden();
		await click(
			page,
			page.getByRole("button", { name: /^Charger une partie/ }),
		);
		const slot = page
			.getByRole("dialog", { name: "Charger une partie" })
			.getByRole("link");
		await expect(slot).toHaveCount(1);
		await expect(slot).toContainText(savedTime);
		// A click on the card opens its actions; the Charger link starts the game.
		await click(page, slot);
		await click(
			page,
			page
				.getByRole("dialog", { name: "Charger une partie" })
				.getByRole("link", { name: "Charger", exact: true }),
		);
		await expect(page.locator("canvas[data-ready=true]")).toBeFocused();
		await expect(
			page
				.getByRole("button", { name: /^Varn/ })
				.and(page.locator(".kf-base-chip")),
		).toBeVisible();
		await expect(oldCanvas).toBeVisible();
	} finally {
		deployment.close();
	}
});
