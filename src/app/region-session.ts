import { startRegionScene } from "../render/region-scene";
import type { Translator } from "../ui/catalogs/format-message";
import { loadSettings } from "../ui/settings";
import { bindFordInput } from "./ford-input";

/** Walk the eroded test region with the game's cameras: no people yet, only the land. */
export async function startRegionSession(
	canvas: HTMLCanvasElement,
	translator: Translator,
) {
	canvas.tabIndex = 0;
	canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%";
	document.body.append(canvas);
	const { rig } = await startRegionScene(canvas);
	bindFordInput(
		canvas,
		(action) => {
			if (action.type === "camera") rig.keys(action.x, action.y, action.turn);
			else if (action.type === "zoom") rig.zoom(action.amount);
			else if (action.type === "orbit") rig.orbit(action.amount, action.tilt);
			else if (action.type === "pan")
				rig.pan(action.delta.x, action.delta.y, canvas.clientHeight);
			else if (action.type === "freeCamera") rig.toggleFree();
		},
		() => {},
		loadSettings(translator.locale).keys,
	);
	canvas.focus();
}
