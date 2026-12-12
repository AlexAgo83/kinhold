import { expect, type Page, test } from "@playwright/test";
import fr from "../src/ui/catalogs/fr.json" with { type: "json" };

test.use({
	locale: "fr-CA",
	reducedMotion: "reduce",
	viewport: { width: 1366, height: 768 },
});

async function openSound(page: Page) {
	await page
		.getByRole("button", { name: fr.settingsTitle, exact: true })
		.click();
	const dialog = page.getByRole("dialog", { name: fr.settingsTitle });
	await dialog.getByRole("tab", { name: fr.settingsSound }).click();
	return dialog;
}

test("saves a track disabled through the Sound settings", async ({ page }) => {
	await page.goto("/");
	const dialog = await openSound(page);
	const track = dialog.getByRole("checkbox", {
		name: "Main Theme",
		exact: true,
	});
	await expect(track).toBeChecked();
	await track.uncheck();
	await expect(track).not.toBeChecked();
	await expect
		.poll(() =>
			page.evaluate(() => {
				const saved = JSON.parse(
					localStorage.getItem("kinfall.settings") ?? "{}",
				);
				return saved.playlist;
			}),
		)
		.toEqual({ disabledTrackIds: ["main-theme"], mode: "cycle" });

	const home = dialog.getByRole("button", { name: /^Accueil/ });
	await home.click();
	await expect(home).toHaveAttribute("aria-expanded", "false");
	await expect(track).toBeHidden();
	await home.click();
	await expect(track).toBeVisible();
	const combat = dialog.getByRole("checkbox", {
		name: "Ford Tension",
		exact: true,
	});
	await expect(combat).toBeChecked();
	await expect(combat).toBeDisabled();

	await page.reload();
	const reopened = await openSound(page);
	await expect(
		reopened.getByRole("checkbox", { name: "Main Theme", exact: true }),
	).not.toBeChecked();
});

test("advances the soundtrack and stops previews when the dialog closes", async ({
	page,
}) => {
	await page.goto("/");
	const dialog = await openSound(page);
	const nowPlaying = (title: string) =>
		dialog.getByText(fr.settingsPlaylistCurrent.replace("{title}", title), {
			exact: true,
		});
	await expect(nowPlaying("Main Theme")).toBeVisible();
	const mode = dialog.getByRole("group", { name: fr.settingsPlaybackMode });
	await mode
		.getByRole("button", { name: fr.settingsPlaybackCycle, exact: true })
		.click();
	await expect(
		mode.getByRole("button", { name: fr.settingsPlaybackShuffle, exact: true }),
	).toBeVisible();
	await mode
		.getByRole("button", { name: fr.settingsPlaybackShuffle, exact: true })
		.click();
	await expect(
		mode.getByRole("button", { name: fr.settingsPlaybackRepeat, exact: true }),
	).toBeVisible();
	await dialog
		.getByRole("button", { name: fr.settingsPlaybackNextTrack, exact: true })
		.click();
	await expect(nowPlaying("Thistlewake Exploration")).toBeVisible();
	await expect(dialog.locator("[aria-current=true]")).toContainText(
		"Thistlewake Exploration",
	);

	const preview = (action: string, title: string) =>
		dialog.getByRole("button", {
			name: fr.settingsPlaylistPreviewLabel
				.replace("{action}", action)
				.replace("{title}", title),
			exact: true,
		});
	await preview(fr.settingsPlaylistListen, "Main Theme").click();
	await expect(preview(fr.settingsPlaylistStop, "Main Theme")).toBeVisible();
	await preview(fr.settingsPlaylistListen, "Close Ambience").click();
	await expect(preview(fr.settingsPlaylistListen, "Main Theme")).toBeVisible();
	await expect(
		preview(fr.settingsPlaylistStop, "Close Ambience"),
	).toBeVisible();
	await dialog
		.getByRole("button", { name: fr.settingsClose, exact: true })
		.click();
	await expect(dialog).toBeHidden();
	await openSound(page);
	await expect(
		preview(fr.settingsPlaylistListen, "Close Ambience"),
	).toBeVisible();
});
