import { configureFinishes } from "../render/bench-off";
import { pawnPickRadius } from "../render/field-picking";
import { startRegionScene } from "../render/region-scene";
import {
	HOURS_PER_DAY,
	TICK_MICROSECONDS,
	TICKS_PER_HOUR,
} from "../sim/game-clock";
import type { MapPoint } from "../sim/point";
import {
	createTranslator,
	type Translator,
} from "../ui/catalogs/format-message";
import { savedCharacter } from "../ui/character-creator";
import { fordPreferences } from "../ui/ford-preferences";
import { initializeMotion, isMotionReduced } from "../ui/motion";
import { mountRegionHud } from "../ui/region-hud";
import { finishesOff, loadSettings, settingsDialog } from "../ui/settings";
import { characterLook } from "./character-look";
import {
	bindFordInput,
	driveFieldCamera,
	type FordAction,
	insideSelection,
} from "./ford-input";
import { type RegionSave, regionId, writeSave } from "./ford-save";

const millisecondsPerHour = (TICK_MICROSECONDS * TICKS_PER_HOUR) / 1000;

export async function startRegionSession(
	canvas: HTMLCanvasElement,
	translator: Translator,
	loaded?: RegionSave,
) {
	const preferences = fordPreferences(translator.locale);
	initializeMotion();
	const settings = loadSettings(translator.locale);
	function applyGraphics() {
		const { graphics } = settings;
		configureFinishes({
			off: finishesOff(graphics),
			vegetation: graphics.vegetation,
			resolution: graphics.resolution,
		});
	}
	applyGraphics();
	const character = loaded ? loaded.character : (savedCharacter() ?? null);
	let selected = false;
	let aiming = false;
	let paused = false;
	const startingHour =
		((loaded?.day ?? 1) - 1) * HOURS_PER_DAY + (loaded?.hour ?? 10);
	let elapsed = 0;
	let resumedAt = 0;
	const runningTime = () => performance.now() - resumedAt;
	function time() {
		const hour =
			startingHour +
			Math.floor(
				(elapsed + (paused ? 0 : runningTime())) / millisecondsPerHour,
			);
		return {
			day: 1 + Math.floor(hour / HOURS_PER_DAY),
			hour: hour % HOURS_PER_DAY,
		};
	}
	const groups = new Set<number>();
	const actions: Parameters<typeof mountRegionHud>[3] = {
		pause: () => dispatch({ type: "pause" }),
		centre: () => dispatch({ type: "centre" }),
		save: () =>
			writeSave(
				{
					version: 2,
					scene: "region",
					region: regionId,
					...view.placement(),
					...time(),
					character,
				},
				view.savePlace(),
			),
		settings: openSettings,
		move: () => {
			dispatch({ type: "aimMove" });
			canvas.focus({ preventScroll: true });
		},
		select: (add, double) => {
			if (!view) return;
			select(!add || !selected);
			if (double) view.rig.centre(view.player());
		},
	};
	let hud = mountRegionHud(canvas, translator, character?.name, actions);
	hud.update(paused, selected, aiming);

	function openSettings() {
		const dialog = settingsDialog(translator, settings, preferences, () => {
			applyGraphics();
			if (settings.language === translator.locale) return;
			translator = createTranslator([settings.language]);
			document.documentElement.lang = translator.locale;
			document.title = translator.formatMessage("title");
			hud = mountRegionHud(
				canvas,
				translator,
				character?.name,
				actions,
				hud.root,
			);
			hud.update(paused, selected, aiming);
			hud.clock(time());
			dialog.close();
			openSettings();
		});
		dialog.addEventListener("close", () => {
			dialog.remove();
			if (!document.querySelector("dialog[open]"))
				canvas.focus({ preventScroll: true });
		});
		document.body.append(dialog);
		dialog.showModal();
	}

	let view: Awaited<ReturnType<typeof startRegionScene>>;
	try {
		view = await startRegionScene(
			canvas,
			character ? characterLook(character) : undefined,
			isMotionReduced,
			loaded,
			() => settings.frameLimit,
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

	function move(point: MapPoint, queue?: boolean) {
		if (selected && view.walkTo(point, queue)) aiming = false;
	}

	function dispatch(action: FordAction) {
		if (!view) return;
		if (driveFieldCamera(view.rig, action, canvas.clientHeight, view.player))
			return;

		switch (action.type) {
			case "pause":
				if (paused) resumedAt = performance.now();
				else elapsed += runningTime();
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
				location.href = "/";
				return;
		}
		hud.update(paused, selected, aiming);
	}

	resumedAt = performance.now();
	function paintClock() {
		const current = time();
		preferences.setGameHour(current.hour);
		hud.clock(current);
		requestAnimationFrame(paintClock);
	}
	paintClock();
	bindFordInput(
		canvas,
		dispatch,
		(start, end) => hud.box(start, end),
		settings.keys,
		true,
	);
	canvas.focus({ preventScroll: true });
}
