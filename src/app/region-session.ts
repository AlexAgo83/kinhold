import { regionLoot } from "../../content/region-loot";
import { configureFinishes } from "../render/bench-off";
import { pawnPickRadius } from "../render/field-picking";
import { startRegionScene } from "../render/region-scene";
import {
	type FieldEvent,
	type FieldOrder,
	fieldOrders,
	type GameSpeed,
} from "../sim/field-orders";
import {
	gameClock,
	HOURS_PER_DAY,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "../sim/game-clock";
import type { MapPoint } from "../sim/point";
import {
	createTranslator,
	type PlainMessage,
	type Translator,
} from "../ui/catalogs/format-message";
import { savedCharacter } from "../ui/character-creator";
import { openCharacterSheet } from "../ui/character-sheet";
import { statisticLabels } from "../ui/character-sheet-profile";
import { fordPreferences } from "../ui/ford-preferences";
import { initializeMotion, isMotionReduced } from "../ui/motion";
import { pauseMenu } from "../ui/pause-menu";
import { mountRegionHud } from "../ui/region-hud";
import type { JournalEntry } from "../ui/region-hud-panels";
import { finishesOff, loadSettings, settingsDialog } from "../ui/settings";
import type { UpdateControls } from "../ui/update-notice";
import { characterLook } from "./character-look";
import { fieldCharacterSession } from "./field-character-session";
import {
	bindFordInput,
	driveFieldCamera,
	type FordAction,
	insideSelection,
} from "./ford-input";
import { type RegionSave, regionId, writeSave } from "./ford-save";
import { regionLootSession, uniqueItems } from "./region-loot-session";

const messages = {
	arrived: "hudEventArrival",
	ordered: "hudEventOrder",
	reached: "hudEventReached",
	wood: "hudEventWood",
	open: "hudEventOpen",
	search: "hudEventSearch",
	carry: "hudEventCarry",
	examine: "hudEventExamine",
} as const satisfies Record<FieldEvent, PlainMessage>;

export async function startRegionSession(
	canvas: HTMLCanvasElement,
	translator: Translator,
	updates: UpdateControls | undefined,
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
	let sheetOpen = false;
	let aiming = false;
	let order: FieldOrder = "move";
	let speed: GameSpeed = 1;
	let resume: Exclude<GameSpeed, 0> = 1;
	let clock: ReturnType<typeof gameClock> | undefined;
	const testClock =
		import.meta.env.MODE === "browser-test"
			? window.kinfallTestClock
			: undefined;
	const clockNow = (now = performance.now()) => testClock?.now ?? now;
	const startingHour =
		loaded?.sheet?.hour ??
		((loaded?.day ?? 1) - 1) * HOURS_PER_DAY + (loaded?.hour ?? 10);
	const gameHours = (elapsed = clock?.sample(clockNow()) ?? 0) =>
		startingHour + elapsed / SIMULATION_MILLISECONDS_PER_HOUR;
	function time(elapsed = clock?.sample(clockNow()) ?? 0) {
		const hour = Math.floor(gameHours(elapsed));
		return {
			day: 1 + Math.floor(hour / HOURS_PER_DAY),
			hour: hour % HOURS_PER_DAY,
		};
	}
	const events: JournalEntry[] = [];
	function journal(message: JournalEntry["message"], point: MapPoint) {
		events.unshift({ hour: time().hour, message, point });
		if (events.length > 3) events.pop();
		hud.journal(events);
	}
	function record(event: FieldEvent, point: MapPoint) {
		journal(messages[event], point);
		if (event === "search") fieldCharacter.search(point);
	}
	const fieldCharacter = fieldCharacterSession(
		character,
		startingHour,
		loaded?.sheet,
		gameHours,
		(event, point) =>
			journal(
				(msg) =>
					msg("sheetLevelRise", {
						name: character?.name ?? msg("varn"),
						statistic: msg(statisticLabels[event.statistic]),
						level: event.level,
					}),
				point,
			),
	);
	const orders = fieldOrders(
		fieldCharacter.paceFactor,
		fieldCharacter.complete,
	);
	const containers = loaded?.loot ? structuredClone(loaded.loot) : regionLoot();
	uniqueItems(fieldCharacter.pack, containers);
	const loot = regionLootSession(
		containers,
		fieldCharacter.pack,
		fieldCharacter.packLimit,
		{
			view: () => view,
			hud: () => hud.loot,
			translator: () => translator,
			journal,
			searched: (point) => fieldCharacter.search(point),
			walk: (point) => {
				orders.add(point, "move", false);
				record("ordered", point);
			},
		},
	);
	const groups = new Set<number>();
	let groundPoint: MapPoint | undefined;
	const actions: Parameters<typeof mountRegionHud>[3] = {
		speed: (value) => dispatch({ type: "speed", value }),
		pause: () => dispatch({ type: "pause" }),
		attach: () => dispatch({ type: "attach" }),
		centre: () => dispatch({ type: "centre" }),
		north: () => view?.rig.north(),
		menu: () => {
			speedBeforeMenu = speed;
			setSpeed(0);
			pause.open();
			update();
		},
		ground: (action) => {
			if (!groundPoint) return;
			if (action === "wait") return dispatch({ type: "order", order: "wait" });
			if (action === "examine") return;
			const travel = action === "go" ? "move" : action;
			loot.cancel();
			if (view.walkTo(groundPoint, travel, false)) {
				order = travel;
				aiming = false;
			}
			update();
		},
		stance: (gait) => {
			dispatch({ type: "gait", gait });
			canvas.focus({ preventScroll: true });
		},
		select: (add, double) => {
			if (!view) return;
			// Shift adds this member to the current selection, even if already selected.
			select(true, add);
			if (double) view.rig.centre(view.player());
		},
		go: (point) => view?.rig.centre(point, true),
		interact: (id, action) => loot.act(id, action),
	};
	let hud = mountRegionHud(
		canvas,
		translator,
		character?.name,
		actions,
		updates,
	);

	let savedProgress: string | undefined;
	function currentSave(): RegionSave {
		return {
			version: 2,
			scene: "region",
			region: regionId,
			...view.placement(),
			...time(),
			character,
			sheet: fieldCharacter.save(),
			loot: containers,
		};
	}
	function progress(snapshot: RegionSave) {
		const sheet = snapshot.sheet;
		// Elapsed time counts as progress once a whole in-game minute has passed.
		return JSON.stringify({
			...snapshot,
			sheet: sheet && { ...sheet, hour: Math.floor(sheet.hour * 60) / 60 },
		});
	}
	function save() {
		const snapshot = currentSave();
		if (!writeSave(snapshot, view.savePlace())) return false;
		savedProgress = progress(snapshot);
		return true;
	}

	let speedBeforeMenu: GameSpeed = 1;
	const pause = pauseMenu({
		resume: () => {
			setSpeed(speedBeforeMenu);
			update();
			canvas.focus({ preventScroll: true });
		},
		save,
		settings: openSettings,
		controls: () => hud.showControls(),
		hasUnsavedProgress: () => progress(currentSave()) !== savedProgress,
		quit: () => {
			location.href = "/";
		},
	});
	pause.translate(translator);

	function openSettings() {
		const dialog = settingsDialog(translator, settings, preferences, () => {
			applyGraphics();
			if (settings.language === translator.locale) return;
			translator = createTranslator([settings.language]);
			pause.translate(translator);
			document.documentElement.lang = translator.locale;
			document.title = translator.formatMessage("title");
			hud = mountRegionHud(
				canvas,
				translator,
				character?.name,
				actions,
				updates,
				hud.root,
			);
			hud.journal(events);
			update();
			dialog.close();
			openSettings();
		});
		dialog.addEventListener("close", () => {
			dialog.remove();
			if (
				!document.querySelector(".kf-settings[open]") &&
				!pause.focusSettings()
			)
				canvas.focus({ preventScroll: true });
		});
		document.body.append(dialog);
		dialog.showModal();
	}

	let view: Awaited<ReturnType<typeof startRegionScene>>;
	try {
		view = await startRegionScene(
			canvas,
			character
				? characterLook({ ...character, worn: fieldCharacter.worn() })
				: undefined,
			isMotionReduced,
			loaded,
			() => settings.frameLimit,
			{
				elapsed: (now) => clock?.sample(clockNow(now)) ?? 0,
				hour: (elapsed) => gameHours(elapsed) % HOURS_PER_DAY,
				measure: () => settings.performancePanel,
				sheetOpen: () => sheetOpen,
				orders,
				event: record,
				loot: containers,
			},
		);
	} catch (error) {
		console.error(error);
		hud.fail();
		return;
	}

	function update() {
		if (!view) return;
		hud.update({
			speed,
			selected,
			aiming,
			stance: orders.gait,
			attached: view.rig.attached,
			yaw: view.rig.yaw,
			binding: settings.keys.centre,
			stats: view.stats(),
		});
	}

	function select(value: boolean, add = false) {
		selected = value || (add && selected);
		aiming = false;
		view.select(selected);
		update();
	}

	function move(point: MapPoint, queue = false) {
		if (!selected) return;
		loot.cancel();
		const travel = order === "wait" ? "move" : order;
		if (view.walkTo(point, travel, queue)) {
			order = travel;
			aiming = false;
		}
	}

	function setSpeed(next: GameSpeed) {
		if (next === speed) return;
		clock?.setSpeed(next, clockNow());
		speed = next;
		if (next !== 0) resume = next;
	}

	function dispatch(action: FordAction) {
		if (!view) return;
		if (driveFieldCamera(view.rig, action, canvas.clientHeight, view.player)) {
			update();
			return;
		}

		switch (action.type) {
			case "map":
				view.toggleMap();
				break;
			case "attach":
				view.rig.toggleAttached(view.player());
				break;
			case "pause":
				setSpeed(speed === 0 ? resume : 0);
				break;
			case "speed":
				setSpeed(action.value);
				break;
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
					marker.visible && insideSelection(marker, action.start, action.end),
					action.add,
				);
			}
			case "select": {
				if (aiming) {
					move(action.point, action.add);
					break;
				}
				const marker = view.marker();
				const hit =
					marker.visible &&
					Math.hypot(action.point.x - marker.x, action.point.y - marker.y) <
						pawnPickRadius;
				select(hit, action.add);
				if (hit && action.double) view.rig.centre(view.player());
				return;
			}
			case "command":
				if (!action.queue) {
					const target = view.lootAt(action.point);
					if (target) {
						hud.loot.showContext(target, action.point);
						return;
					}
				}
				move(action.point, action.queue);
				if (selected && !action.queue) {
					groundPoint = action.point;
					hud.ground.show(
						action.point,
						translator.formatMessage("hudGround"),
						new Set(["go", "gather", "work", "wait"]),
					);
				}
				break;
			case "gait":
				if (selected) orders.setGait(action.gait);
				break;
			case "order":
				if (!selected) return;
				order = action.order;
				aiming = order !== "wait";
				if (!aiming) view.wait();
				break;
			case "sheet": {
				hud.closePanel();
				sheetOpen = true;
				const previousSpeed = speed;
				setSpeed(0);
				openCharacterSheet(
					translator,
					[
						fieldCharacter.sheet(
							character?.name ?? translator.formatMessage("varn"),
							view.player,
							loot.drop,
						),
					],
					() => {
						sheetOpen = false;
						view.dress(new Set(fieldCharacter.worn()));
						setSpeed(previousSpeed);
						update();
					},
					{
						create: async (stage) =>
							(await import("../render/model-preview")).modelPreview(stage),
						still: isMotionReduced() || settings.graphics.preset === "low",
					},
				);
				break;
			}
			case "cancel":
				if (hud.closePanel()) return;
				if (view.rig.overview) {
					view.toggleMap();
					break;
				}
				if (aiming) {
					aiming = false;
					break;
				}
				actions.menu();
				return;
		}
		update();
	}

	if (loaded) savedProgress = progress(currentSave());
	clock = gameClock(clockNow());
	record("arrived", view.player());
	let performancePaint = -Infinity;
	// On the map the figure is a few pixels tall: a pin marks it.
	const pin = document.createElement("div");
	pin.className = "kf-map-pin";
	pin.setAttribute("aria-hidden", "true");
	canvas.after(pin);
	function paint() {
		const now = performance.now();
		const sampleTime = clockNow(now);
		const elapsed = clock?.sample(sampleTime) ?? 0;
		const current = time(elapsed);
		preferences.setGameHour(current.hour);
		hud.clock(current, elapsed, sampleTime);
		update();
		hud.waypoints(view.waypoints());
		loot.frame();
		pin.hidden = !view.rig.overview;
		if (!pin.hidden) {
			const { x, y } = view.marker();
			pin.style.left = `${x}px`;
			pin.style.top = `${y}px`;
		}
		if (!settings.performancePanel || now - performancePaint >= 250) {
			hud.performance(
				settings.performancePanel,
				settings.performancePanel ? view.timing() : undefined,
			);
			performancePaint = settings.performancePanel ? now : -Infinity;
		}
		requestAnimationFrame(paint);
	}
	requestAnimationFrame(paint);
	bindFordInput(
		canvas,
		dispatch,
		(start, end) => hud.box(start, end),
		settings.keys,
	);
	canvas.focus({ preventScroll: true });
}
