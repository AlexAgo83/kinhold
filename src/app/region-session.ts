import { startRegionScene } from "../render/region-scene";
import type { Translator } from "../ui/catalogs/format-message";
import { savedCharacter } from "../ui/character-creator";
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
	// The character made in the creator walks the region.
	const character = savedCharacter();
	const { rig, walkTo, player } = await startRegionScene(
		canvas,
		character && {
			figure: character.body === "woman" ? 0 : 1,
			look: {
				proportions: character.proportions,
				worn: new Set(character.worn),
				head: character.head,
				hair: character.hair,
				beard: character.beard,
			},
		},
	);
	rig.centre(player());
	bindFordInput(
		canvas,
		(action) => {
			if (action.type === "camera") rig.keys(action.x, action.y, action.turn);
			else if (action.type === "zoom") rig.zoom(action.amount);
			else if (action.type === "orbit") rig.orbit(action.amount, action.tilt);
			else if (action.type === "pan")
				rig.pan(action.delta.x, action.delta.y, canvas.clientHeight);
			else if (action.type === "freeCamera") rig.toggleFree();
			else if (action.type === "command") walkTo(action.point);
			else if (action.type === "centre") rig.centre(player());
		},
		() => {},
		loadSettings(translator.locale).keys,
	);
	// No in-game bar yet: Escape goes back to the main screen.
	window.addEventListener("keydown", (event) => {
		if (event.key === "Escape") location.href = "/";
	});
	canvas.focus();
}
