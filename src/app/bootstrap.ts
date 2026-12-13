import { soundEffects } from "../audio/effects";
import { createTranslator } from "../ui/catalogs/format-message";
import { fordPreferences } from "../ui/ford-preferences";
import { showLoading } from "../ui/loading";
import { mountMainMenu } from "../ui/main-menu";
import { initializeMotion } from "../ui/motion";
import { mountShell, mountWindowNotice } from "../ui/mount-shell";
import { finishesOff, loadSettings } from "../ui/settings";
import { playlistTracks, screenAudio } from "./ambient-music";
import { startClientUpdates } from "./client-update";
import { deleteSave, listSaves, readSlot, renameSave } from "./ford-save";
import { menuSaves } from "./menu-saves";
import { blockPageZoom } from "./page-zoom";
import { APP_VERSION } from "./version";

export function bootstrap(): void {
	blockPageZoom();
	const query = new URLSearchParams(location.search);
	const studio =
		(import.meta.env.DEV && location.pathname === "/model-viewer") ||
		query.get("viewer") === "1";
	const region = query.get("region") === "1";
	const creator = query.get("new") === "1";
	const settings = loadSettings(
		createTranslator(navigator.languages).locale,
		playlistTracks,
	);
	const soundtrack = screenAudio(
		() => settings.sound,
		studio ? "other" : region ? "region" : creator ? "other" : "home",
		() => settings.playlist,
	);
	if (studio) {
		void Promise.all([
			import("../ui/model-viewer"),
			import("../render/model-preview"),
			import("../render/model-manifest"),
			import("../render/model-assets"),
			import("./combat-sim-view"),
			import("./world-view"),
		]).then(
			([
				{ mountModelViewer },
				{ modelPreview },
				{ studioModels },
				{ modelSummary },
				{ combatSimView },
				{ worldView },
			]) =>
				mountModelViewer(
					studioModels,
					modelPreview,
					modelSummary,
					{ build: combatSimView, world: worldView },
					soundtrack.save,
				),
		);
		return;
	}
	const updates = startClientUpdates();
	const translator = createTranslator([settings.language]);
	mountWindowNotice(translator);
	if (region) {
		const slot =
			query.get("load") === "1"
				? readSlot(query.get("slot") ?? undefined)
				: undefined;
		const loaded = slot?.save;
		const canvas = mountShell(translator, APP_VERSION, false);
		const loading = showLoading(
			translator,
			loaded ? "loadingSave" : "loadingValley",
		);
		void import("./region-session")
			.then(({ startRegionSession }) =>
				startRegionSession(
					canvas,
					translator,
					updates,
					settings,
					soundtrack,
					loaded,
					slot?.playSeconds,
				),
			)
			.finally(loading.done);
		return;
	}
	if (creator) {
		initializeMotion();
		fordPreferences(translator.locale);
		const loading = showLoading(translator, "loadingCreator");
		void Promise.all([
			import("../ui/character-creator"),
			import("../render/model-preview"),
			import("../render/bench-off"),
		]).then(
			([
				{ mountCharacterCreator },
				{ modelPreview },
				{ configureFinishes },
			]) => {
				const { graphics } = settings;
				configureFinishes({
					off: finishesOff(graphics),
					vegetation: graphics.vegetation,
					blur: graphics.blur,
					resolution: graphics.resolution,
				});
				mountCharacterCreator(
					translator,
					modelPreview,
					() => {
						soundtrack.save();
						location.href = "/?region=1";
					},
					loading.done,
					soundtrack.save,
				);
			},
		);
		return;
	}
	soundEffects(soundtrack.audio).clickButtons();
	const preferences = fordPreferences(translator.locale);
	const saves = listSaves();
	if (saves[0]) preferences.setGameHour(saves[0].save.hour);
	mountMainMenu(
		translator,
		`${APP_VERSION} · ${import.meta.env.KINFALL_COMMIT}`,
		settings,
		preferences,
		menuSaves(),
		{ remove: deleteSave, rename: renameSave },
		soundtrack.playlist,
		updates,
		soundtrack.apply,
		soundtrack.save,
	);
}
