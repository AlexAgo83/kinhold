import { startEmptyScene } from "../render/empty-scene";
import { createTranslator } from "../ui/catalogs/format-message";
import { mountShell } from "../ui/mount-shell";
import { APP_VERSION } from "./version";

export function bootstrap(): void {
	if (import.meta.env.DEV && location.pathname === "/ui-gallery") {
		void import("../ui/gallery").then(({ mountGallery }) => mountGallery());
		return;
	}
	const translator = createTranslator(navigator.languages);
	const canvas = mountShell(translator, APP_VERSION);
	startEmptyScene(canvas);
}
