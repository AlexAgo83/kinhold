import { audioEngine } from "../audio/audio-engine";
import { soundEffects } from "../audio/effects";
import { musicPlayer } from "../audio/music";
import { ambientPlaylist } from "../audio/playlist";
import { createTranslator } from "../ui/catalogs/format-message";
import { fordPreferences } from "../ui/ford-preferences";
import { showLoading } from "../ui/loading";
import { mountMainMenu } from "../ui/main-menu";
import { initializeMotion } from "../ui/motion";
import { mountShell, mountWindowNotice } from "../ui/mount-shell";
import { finishesOff, loadSettings } from "../ui/settings";
import { menuTracks, playAmbient } from "./ambient-music";
import { startClientUpdates } from "./client-update";
import { deleteSave, listSaves, readSlot, renameSave } from "./ford-save";
import { menuSaves } from "./menu-saves";
import { APP_VERSION } from "./version";

export function bootstrap(): void {
	if (
		(import.meta.env.DEV && location.pathname === "/model-viewer") ||
		new URLSearchParams(location.search).get("viewer") === "1"
	) {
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
				mountModelViewer(studioModels, modelPreview, modelSummary, {
					build: combatSimView,
					world: worldView,
				}),
		);
		return;
	}
	const updates = startClientUpdates();
	const settings = loadSettings(createTranslator(navigator.languages).locale);
	const translator = createTranslator([settings.language]);
	mountWindowNotice(translator);
	const query = new URLSearchParams(location.search);
	if (query.get("region") === "1") {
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
					loaded,
					slot?.playSeconds,
				),
			)
			.finally(loading.done);
		return;
	}
	if (query.get("new") === "1") {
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
						location.href = "/?region=1";
					},
					loading.done,
				);
			},
		);
		return;
	}
	const audio = audioEngine(() => settings.sound);
	soundEffects(audio).clickButtons();
	// The menu cycles the ambient playlist, never the same track twice in a row.
	playAmbient(
		musicPlayer(audio),
		ambientPlaylist(menuTracks, Math.random),
		true,
	);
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
		updates,
		audio.apply,
	);
}
