import { startEmptyScene } from "../render/empty-scene";
import { createTranslator } from "../ui/catalogs/format-message";
import { mountShell } from "../ui/mount-shell";
import { startCombatSession } from "./combat-session";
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
	const translator = createTranslator(navigator.languages);
	const query = new URLSearchParams(location.search);
	const combat = query.get("combat") === "1";
	const ford = query.get("ford") === "1";
	const canvas = mountShell(translator, APP_VERSION, !combat && !ford, !ford);
	if (ford) {
		void import("./ford-session").then(({ startFordSession }) =>
			startFordSession(canvas, translator),
		);
	} else if (combat) {
		startCombatSession(canvas, translator);
	} else {
		startEmptyScene(canvas);
	}
}
