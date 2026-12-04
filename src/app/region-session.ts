import { configureFinishes } from "../render/bench-off";
import { pawnPickRadius } from "../render/field-picking";
import { startRegionScene } from "../render/region-scene";
import type { CombatPoint } from "../sim/combat-types";
import type { Translator } from "../ui/catalogs/format-message";
import { savedCharacter } from "../ui/character-creator";
import { fordPreferences } from "../ui/ford-preferences";
import { initializeMotion, isMotionReduced } from "../ui/motion";
import { mountRegionHud } from "../ui/region-hud";
import { finishesOff, loadSettings } from "../ui/settings";
import { characterLook } from "./character-look";
import {
	bindFordInput,
	driveFieldCamera,
	type FordAction,
	insideSelection,
} from "./ford-input";

export async function startRegionSession(
	canvas: HTMLCanvasElement,
	translator: Translator,
) {
	fordPreferences(translator.locale);
	initializeMotion();
	const { graphics, keys } = loadSettings(translator.locale);
	configureFinishes({
		off: finishesOff(graphics),
		vegetation: graphics.vegetation,
		resolution: graphics.resolution,
	});
	const character = savedCharacter();
	let selected = false;
	let aiming = false;
	let paused = false;
	const groups = new Set<number>();
	const hud = mountRegionHud(canvas, translator, character?.name, {
		pause: () => dispatch({ type: "pause" }),
		centre: () => dispatch({ type: "centre" }),
		move: () => {
			dispatch({ type: "aimMove" });
			canvas.focus({ preventScroll: true });
		},
		select: (add, double) => {
			if (!view) return;
			select(!add || !selected);
			if (double) view.rig.centre(view.player());
		},
	});
	hud.update(paused, selected, aiming);

	let view: Awaited<ReturnType<typeof startRegionScene>>;
	try {
		view = await startRegionScene(
			canvas,
			character && characterLook(character),
			isMotionReduced,
		);
	} catch (error) {
		console.error(error);
		hud.fail();
		return;
	}

	function select(value: boolean) {
		selected = value;
		aiming = false;
		view.select(value);
		hud.update(paused, selected, aiming);
	}

	function move(point: CombatPoint, queue?: boolean) {
		if (selected && view.walkTo(point, queue)) aiming = false;
	}

	function dispatch(action: FordAction) {
		if (!view) return;
		if (driveFieldCamera(view.rig, action, canvas.clientHeight, view.player))
			return;

		switch (action.type) {
			case "pause":
				paused = !paused;
				view.pause(paused);
				break;
			case "speed":
				if (action.value === 0) dispatch({ type: "pause" });
				return;
			case "selectAll":
				return select(true);
			case "group":
				if (action.assign) {
					if (selected) groups.add(action.number);
					else groups.delete(action.number);
				} else if (groups.has(action.number)) select(true);
				return;
			case "box": {
				const marker = view.marker();
				return select(
					(action.add && selected) ||
						(marker.visible &&
							insideSelection(marker, action.start, action.end)),
				);
			}
			case "select": {
				if (aiming) {
					move(action.point, action.add);
					break;
				}
				const marker = view.marker();
				if (
					marker.visible &&
					Math.hypot(action.point.x - marker.x, action.point.y - marker.y) <
						pawnPickRadius
				) {
					select(!action.add || !selected);
					if (action.double) view.rig.centre(view.player());
				} else if (!action.add) select(false);
				return;
			}
			case "command":
				move(action.point, action.queue);
				break;
			case "aimMove":
				aiming = selected;
				break;
			case "cancel":
				aiming = false;
				hud.closeControls();
				break;
		}
		hud.update(paused, selected, aiming);
	}

	bindFordInput(canvas, dispatch, hud.box, keys, true);
	canvas.focus({ preventScroll: true });
}
