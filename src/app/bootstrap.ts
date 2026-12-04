import { configureFinishes } from "../render/bench-off";
import { createTranslator } from "../ui/catalogs/format-message";
import { fordPreferences } from "../ui/ford-preferences";
import { showLoading } from "../ui/loading";
import { mountMainMenu } from "../ui/main-menu";
import { mountShell } from "../ui/mount-shell";
import { finishesOff, loadSettings } from "../ui/settings";
import { startCombatSession } from "./combat-session";
import { readSave } from "./ford-save";
import { APP_VERSION } from "./version";

export function bootstrap(): void {
	const playtest = document.querySelector<HTMLMetaElement>(
		'meta[name="kinfall-playtest"]',
	);
	if (playtest) {
		const build =
			document.querySelector<HTMLMetaElement>('meta[name="kinfall-build"]')
				?.content ?? APP_VERSION;
		void import("./playtest").then(({ startPlaytest }) =>
			startPlaytest(playtest.content, build),
		);
		return;
	}
	if (import.meta.env.DEV && location.pathname === "/ui-gallery") {
		void import("../ui/gallery").then(({ mountGallery }) => mountGallery());
		return;
	}
	if (
		(import.meta.env.DEV && location.pathname === "/model-viewer") ||
		new URLSearchParams(location.search).get("viewer") === "1"
	) {
		void Promise.all([
			import("../ui/model-viewer"),
			import("../render/model-preview"),
			import("../render/model-manifest"),
		]).then(
			([
				{ mountModelViewer },
				{ modelPreview },
				{ modelManifest, generatedModels },
			]) =>
				mountModelViewer([...modelManifest, ...generatedModels], modelPreview),
		);
		return;
	}
	const settings = loadSettings(createTranslator(navigator.languages).locale);
	const translator = createTranslator([settings.language]);
	const query = new URLSearchParams(location.search);
	const combat = query.get("combat") === "1";
	const ford = query.get("ford") === "1";
	const fordBench = import.meta.env.DEV && query.get("bench") === "ford";
	if (query.get("bench") === "1") {
		const canvas = mountShell(translator, APP_VERSION);
		void import("../render/bench-scene").then(({ startBenchScene }) =>
			startBenchScene(canvas, query),
		);
		return;
	}
	if (query.get("region") === "1") {
		const saved = query.get("load") === "1" ? readSave() : undefined;
		const loaded = saved?.version === 2 ? saved : undefined;
		const canvas = mountShell(translator, APP_VERSION, false);
		const loading = showLoading(
			translator,
			loaded ? "loadingSave" : "loadingValley",
		);
		void import("./region-session")
			.then(({ startRegionSession }) =>
				startRegionSession(canvas, translator, loaded),
			)
			.finally(loading.done);
		return;
	}
	if (query.get("new") === "1") {
		fordPreferences(translator.locale);
		const loading = showLoading(translator, "loadingCreator");
		void Promise.all([
			import("../ui/character-creator"),
			import("../render/model-preview"),
		]).then(([{ mountCharacterCreator }, { modelPreview }]) =>
			mountCharacterCreator(
				translator,
				modelPreview,
				() => {
					location.href = "/?region=1";
				},
				loading.done,
			),
		);
		return;
	}
	if (!combat && !ford && !fordBench) {
		fordPreferences(translator.locale);
		mountMainMenu(
			translator,
			APP_VERSION,
			settings,
			(changed) => {
				if (changed.language !== translator.locale) location.reload();
			},
			readSave(),
		);
		return;
	}
	const { graphics } = settings;
	configureFinishes({
		off: finishesOff(graphics),
		vegetation: graphics.vegetation,
		resolution: graphics.resolution,
	});
	const canvas = mountShell(translator, APP_VERSION, !ford && !fordBench);
	if (fordBench) {
		void import("./ford-bench").then(({ startFordBench }) =>
			startFordBench(canvas),
		);
	} else if (ford) {
		const load = query.get("load") === "1";
		if (!load && query.get("solo") !== "1") {
			void import("./ferry-session").then(({ startFerrySession }) =>
				startFerrySession(canvas, translator),
			);
			return;
		}
		const saved = load ? readSave() : undefined;
		const loaded = saved?.version === 1 ? saved : undefined;
		const loading = showLoading(
			translator,
			loaded ? "loadingSave" : "loadingValley",
		);
		void import("./ford-session")
			.then(({ startFordSession }) =>
				startFordSession(canvas, translator, loaded),
			)
			.then(() => {
				const wait = () =>
					canvas.dataset.ready || canvas.dataset.failed
						? loading.done()
						: requestAnimationFrame(wait);
				wait();
			}, loading.done);
	} else {
		startCombatSession(canvas, translator);
	}
}
