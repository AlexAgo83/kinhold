import { startEmptyScene } from "../render/empty-scene";
import { createTranslator } from "../ui/catalogs/format-message";
import { mountShell } from "../ui/mount-shell";
import { APP_VERSION } from "./version";

export async function bootstrap(): Promise<void> {
	const translator = createTranslator(navigator.languages);
	if (import.meta.env.DEV && location.pathname === "/ui-gallery") {
		const { mountGallery } = await import("../ui/gallery");
		mountGallery(translator);
		return;
	}
	const canvas = mountShell(translator, APP_VERSION);
	startEmptyScene(canvas);
}
