import { regionLoot } from "../../content/region-loot";
import { audioEngine } from "../audio/audio-engine";
import { configureFinishes } from "../render/bench-off";
import { pawnPickRadius } from "../render/field-picking";
import { startRegionScene } from "../render/region-scene";
import type { FieldEvent, FieldOrder, GameSpeed } from "../sim/field-orders";
import { HOURS_PER_DAY, SLEEP_SPEED } from "../sim/game-clock";
import type { MapPoint } from "../sim/point";
import {
	createTranslator,
	type Translator,
} from "../ui/catalogs/format-message";
import { savedCharacter } from "../ui/character-creator";
import { openCharacterSheet } from "../ui/character-sheet";
import { fordPreferences } from "../ui/ford-preferences";
import { showGameOver } from "../ui/game-over";
import { mapPin } from "../ui/map-pin";
import { initializeMotion, isMotionReduced } from "../ui/motion";
import { pauseMenu } from "../ui/pause-menu";
import { mountRegionHud } from "../ui/region-hud";
import type { JournalEntry } from "../ui/region-hud-panels";
import { finishesOff, loadSettings, settingsDialog } from "../ui/settings";
import type { UpdateControls } from "../ui/update-notice";
import { characterLook } from "./character-look";
import {
	bindFordInput,
	driveFieldCamera,
	type FordAction,
	insideSelection,
} from "./ford-input";
import {
	listSaves,
	type RegionSave,
	regionId,
	saveProgress,
	writeSave,
} from "./ford-save";
import { menuSaves } from "./menu-saves";
import { sheetRenderer } from "./region-card";
import { companyRoster, regionCompany, watchCompany } from "./region-company";
import { regionLootSession, uniqueItems } from "./region-loot-session";
import { messages } from "./region-messages";
import { regionSounds } from "./region-sounds";
import { regionTime } from "./region-time";

export async function startRegionSession(
	canvas: HTMLCanvasElement,
	translator: Translator,
	updates: UpdateControls | undefined,
	loaded?: RegionSave,
) {
	const preferences = fordPreferences(translator.locale);
	initializeMotion();
	const settings = loadSettings(translator.locale);
	const audio = audioEngine(() => settings.sound);
	const sounds = regionSounds(audio);
	function applyGraphics() {
		audio.apply();
		const { graphics } = settings;
		configureFinishes({
			off: finishesOff(graphics),
			vegetation: graphics.vegetation,
			blur: graphics.blur,
			resolution: graphics.resolution,
		});
	}
	applyGraphics();
	const member = loaded?.company[loaded.selected];
	let selected = false;
	let sheetOpen = false;
	let aiming = false;
	let order: FieldOrder = "move";
	let speed: GameSpeed = 1;
	let resume: Exclude<GameSpeed, 0> = 1;
	const startingHour =
		member?.sheet?.hour ??
		((loaded?.day ?? 1) - 1) * HOURS_PER_DAY + (loaded?.hour ?? 10);
	const clock = regionTime(startingHour);
	const gameHours = clock.hours;
	const time = clock.calendar;
	const events: JournalEntry[] = [];
	function journal(message: JournalEntry["message"], point: MapPoint) {
		events.unshift({ hour: time().hour, message, point });
		if (events.length > 3) events.pop();
		hud.journal(events);
	}
	function record(event: FieldEvent, point: MapPoint) {
		journal(messages[event], point);
		sounds.event(event, point);
		if (event === "search") lead().fieldCharacter.search(point);
	}
	const company = regionCompany(
		loaded?.company ?? [{ character: savedCharacter() ?? null }],
		startingHour,
		gameHours,
		{
			translator: () => translator,
			lowPreset: () => settings.graphics.preset === "low",
			changed: () => update(),
			journal,
		},
	);
	const first = company[0];
	if (!first) throw new Error("A region session needs a company member.");
	// The roster index of the member the player controls.
	let leader = loaded?.selected ?? 0;
	const lead = () => company[leader] ?? first;
	const containers = loaded?.loot ? structuredClone(loaded.loot) : regionLoot();
	uniqueItems(
		company.map(({ fieldCharacter }) => fieldCharacter.pack),
		containers,
	);
	const loot = regionLootSession(containers, () => lead().fieldCharacter, {
		view: () => view,
		hud: () => hud.loot,
		translator: () => translator,
		journal,
		searched: (point) => lead().fieldCharacter.search(point),
		walk: (point) => {
			lead().orders.add(point, "move", false);
			record("ordered", point);
		},
	});
	// Control group number to roster index.
	const groups = new Map<number, number>();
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
		pick: (index, add) => pick(index, add),
		ground: (action) => {
			if (!groundPoint) return;
			if (action === "wait" || action === "rest")
				return dispatch({ type: "order", order: action });
			if (action === "examine") return;
			order = action === "go" ? "move" : action;
			move(groundPoint);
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
		lead().character?.name,
		actions,
		updates,
	);
	let savedProgress: string | undefined;
	function currentSave(): RegionSave {
		return {
			version: 3,
			scene: "region",
			region: regionId,
			...time(),
			company: view.placements().map((place, index) => ({
				...place,
				character: company[index]?.character ?? null,
				sheet: company[index]?.fieldCharacter.save(),
			})),
			selected: leader,
			loot: containers,
		};
	}
	function save() {
		const snapshot = currentSave();
		if (!writeSave(snapshot, view.savePlace())) return false;
		savedProgress = saveProgress(snapshot);
		return true;
	}
	let speedBeforeMenu: GameSpeed = 1;
	let over = false;
	const pause = pauseMenu({
		resume: () => {
			setSpeed(speedBeforeMenu);
			update();
			canvas.focus({ preventScroll: true });
		},
		save,
		settings: openSettings,
		controls: () => hud.showControls(),
		hasUnsavedProgress: () => saveProgress(currentSave()) !== savedProgress,
		status: () => ({ ...time(), savedAt: listSaves()[0]?.savedAt ?? null }),
		saves: menuSaves,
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
				lead().character?.name,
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
			company.map(({ character, fieldCharacter, spawn, orders }) => ({
				look: character
					? characterLook({ ...character, worn: fieldCharacter.worn() })
					: undefined,
				spawn,
				orders,
			})),
			isMotionReduced,
			() => settings.frameLimit,
			{
				elapsed: clock.elapsed,
				hour: (elapsed) => gameHours(elapsed) % HOURS_PER_DAY,
				measure: () => settings.performancePanel,
				sheetOpen: () => sheetOpen,
				selected: () => leader,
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
		const body = lead().card.condition();
		const stats = view.stats();
		const msg = translator.formatMessage;
		hud.update({
			needs: body.needs,
			wound: body.wound,
			portrait: lead().card.portrait,
			name: lead().name(msg),
			roster: companyRoster(company, msg, selected ? leader : -1),
			speed,
			selected,
			aiming,
			stance: lead().orders.gait,
			attached: view.rig.attached,
			yaw: view.rig.yaw,
			binding: settings.keys.centre,
			stats: { ...stats, mind: body.mind, health: body.worst },
		});
	}
	/** Hands control to the member at `index`, and selects them. */
	function pick(index: number, add = false) {
		if (!company[index] || company[index].orders.down) return;
		leader = index;
		select(true, add);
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
		const travel = order === "wait" || order === "rest" ? "move" : order;
		if (view.walkTo(point, travel, queue)) {
			order = travel;
			aiming = false;
		}
	}
	function setSpeed(next: GameSpeed) {
		if (next === speed) return;
		speed = next;
		if (next !== 0) resume = next;
		pace();
	}
	// While the whole company rests, time runs at sleep speed until someone wakes.
	let clockSpeed: number = 1;
	function pace() {
		const asleep = company.every(({ orders }) => orders.resting || orders.down);
		const next = speed && asleep ? SLEEP_SPEED : speed;
		if (next === clockSpeed) return;
		clock.setSpeed(next);
		clockSpeed = next;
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
					if (selected) groups.set(action.number, leader);
					else groups.delete(action.number);
					// Unassigned, a number key picks the member on that roster tile.
				} else pick(groups.get(action.number) ?? action.number - 1);
				return;
			case "box": {
				const inside = view
					.markers()
					.findIndex(
						(marker) =>
							marker.visible &&
							insideSelection(marker, action.start, action.end),
					);
				return inside < 0
					? select(false, action.add)
					: pick(inside, action.add);
			}
			case "select": {
				if (aiming) {
					move(action.point, action.add);
					break;
				}
				const hit = view
					.markers()
					.findIndex(
						(marker) =>
							marker.visible &&
							Math.hypot(action.point.x - marker.x, action.point.y - marker.y) <
								pawnPickRadius,
					);
				if (hit < 0) return select(false, action.add);
				pick(hit, action.add);
				if (action.double) view.rig.centre(view.player());
				return;
			}
			case "command": {
				const target = action.queue ? undefined : view.lootAt(action.point);
				if (target && action.hold)
					return hud.loot.showContext(target, action.point);
				if (target) return hud.loot.runDefault(target);
				if (!action.hold) return move(action.point, action.queue);
				if (!selected) return;
				groundPoint = action.point;
				hud.ground.show(action.point);
				break;
			}
			case "gait":
				if (selected) lead().orders.setGait(action.gait);
				break;
			case "order":
				if (!selected) return;
				order = action.order;
				aiming = order !== "wait" && order !== "rest";
				if (order === "wait") view.wait();
				if (order === "rest") view.rest();
				break;
			case "sheet": {
				hud.closePanel();
				sheetOpen = true;
				const previousSpeed = speed;
				setSpeed(0);
				sounds.page();
				openCharacterSheet(
					translator,
					company.map(({ fieldCharacter, name }) =>
						sounds.used(
							fieldCharacter.sheet(
								name(translator.formatMessage),
								view.player,
								(id) => loot.drop(id, fieldCharacter.pack),
							),
						),
					),
					() => {
						sheetOpen = false;
						view.dress(
							company.map(
								({ fieldCharacter }) => new Set(fieldCharacter.worn()),
							),
						);
						for (const { card } of company) card.refreshPortrait();
						setSpeed(previousSpeed);
						update();
					},
					sheetRenderer(
						isMotionReduced() || settings.graphics.preset === "low",
					),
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
	if (loaded) savedProgress = saveProgress(currentSave());
	clock.start();
	record("arrived", view.player());
	sounds.arrive();
	for (const { card } of company) card.refreshPortrait();
	let performancePaint = -Infinity;
	const pin = mapPin(canvas);
	function paint() {
		const now = performance.now();
		const sampleTime = clock.now(now);
		const elapsed = clock.elapsed(now);
		const current = time(elapsed);
		preferences.setGameHour(current.hour);
		hud.clock(current, elapsed, sampleTime);
		update();
		hud.waypoints(view.waypoints());
		loot.frame(gameHours(elapsed));
		if (watchCompany(company, journal, view.placements) && !over) {
			// The clock keeps running behind the end screen so the fall plays out.
			over = true;
			showGameOver(translator, time().day, listSaves().length > 0);
		}
		// Control passes from a dead member to the first living one.
		if (lead().orders.down)
			pick(company.findIndex(({ orders }) => !orders.down));
		pace();
		pin(view.rig.overview ? view.marker() : undefined);
		sounds.frame(view, gameHours(elapsed) % HOURS_PER_DAY);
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
