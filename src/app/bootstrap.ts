import { startEmptyScene } from "../render/empty-scene";
import { createTranslator } from "../ui/catalogs/format-message";
import { mountShell } from "../ui/mount-shell";
import { startCombatSession } from "./combat-session";
import { APP_VERSION } from "./version";

export function bootstrap(): void {
	if (import.meta.env.DEV && location.pathname === "/ui-gallery") {
		void import("../ui/gallery").then(({ mountGallery }) => mountGallery());
		return;
	}
	const translator = createTranslator(navigator.languages);
	const combat = new URLSearchParams(location.search).get("combat") === "1";
	const canvas = mountShell(translator, APP_VERSION, !combat);
	if (combat) {
		startCombatSession(canvas, translator);
	} else {
		startEmptyScene(canvas);
	}
}
