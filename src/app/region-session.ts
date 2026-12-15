import { regionLoot } from "../../content/region-loot";
import { configureFinishes } from "../render/bench-off";
import { bodyAt } from "../render/body-shapes";
import { pawnPickRadius } from "../render/field-picking";
import { orderPathOverlay } from "../render/order-paths";
import { fieldOfView, startRegionScene } from "../render/region-scene";
import { windAt } from "../render/world-wind";
import type { FieldOrder, GameSpeed } from "../sim/field-orders";
import { HOURS_PER_DAY, SLEEP_SPEED } from "../sim/game-clock";
import type { Dog } from "../sim/pack";
import type { MapPoint } from "../sim/point";
import { heeds } from "../sim/recruit";
import { residentSite } from "../sim/resident";
import { campSizeOf } from "../sim/resident-camp";
import { swims } from "../sim/swim";
import { raining } from "../sim/weather";
import { generateCoarseField } from "../sim/world/coarse-field";
import { placesOf } from "../sim/world/seed-places";
import {
	createTranslator,
	type Translator,
} from "../ui/catalogs/format-message";
import type { SheetLoot } from "../ui/character-sheet-model";
import { fordPreferences } from "../ui/ford-preferences";
import { showGameOver } from "../ui/game-over";
import { groundDefaults } from "../ui/ground-menu";
import { initializeMotion, isMotionReduced } from "../ui/motion";
import { pauseMenu } from "../ui/pause-menu";
import { mountRegionHud } from "../ui/region-hud";
import { residentNameKeys, residentRoleKeys } from "../ui/resident-card";
import {
	finishesOff,
	type Settings,
	saveSettings,
	settingsDialog,
} from "../ui/settings";
import type { UpdateControls } from "../ui/update-notice";
import type { screenAudio } from "./ambient-music";
import { characterLook } from "./character-look";
import { bindFordInput, driveFieldCamera, type FordAction } from "./ford-input";
import { listSaves, type RegionSave, regionDefinition } from "./ford-save";
import { createGeneratedTiles } from "./ground-tiles";
import { lootPicture } from "./loot-picture";
import { menuSaves } from "./menu-saves";
import { newCompany } from "./new-company";
import { bodyLoot } from "./region-body-loot";
import { regionCamp } from "./region-camp";
import { combatState, inspectedHostile } from "./region-combat";
import { companyRoster, regionCompany, watchCompany } from "./region-company";
import { regionExploring } from "./region-exploring";
import { regionHistory } from "./region-history";
import { regionJournal } from "./region-journal";
import { regionLootSession, uniqueItems } from "./region-loot-session";
import { regionPackSession } from "./region-pack-session";
import { recruitMember } from "./region-recruit";
import {
	inspectedResident,
	lootPlants,
	regionResidents,
	residentBody,
} from "./region-residents";
import { regionSaving } from "./region-saving";
import {
	chosenMembers,
	isWoman,
	livingMembers,
	membersInside,
} from "./region-selection";
import { openCompanySheet } from "./region-sheet";
import { regionSounds } from "./region-sounds";
import { regionTime } from "./region-time";
import { regionTrade } from "./region-trade";
import { rainShare } from "./region-weather";
import { groundFits, wildLoot } from "./region-wild-loot";
import { wildStream } from "./region-wild-stream";
import { rightClick } from "./right-click";
import { moveSession } from "./save-moved";
import { cameraOnMap } from "./world-map-camera";
import { type MapWhere, worldMapSession } from "./world-map-session";
import { drawWorldSeed } from "./world-seed";

export async function startRegionSession(
	canvas: HTMLCanvasElement,
	translator: Translator,
	updates: UpdateControls | undefined,
	settings: Settings,
	soundtrack: ReturnType<typeof screenAudio>,
	loaded?: RegionSave,
	/** Seconds played in the loaded save before this session. */
	playedBefore?: number,
) {
	const preferences = fordPreferences(translator.locale);
	initializeMotion();
	function applyGraphics() {
		soundtrack.apply();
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
	const others = new Set<number>(); // selected beside the leader
	let sheetOpen = false;
	// The HUD frame: set once the region is up, then run by the scene right after each draw (see startRegionScene).
	let frame = () => {};
	let aiming = false;
	let order: FieldOrder = "move";
	let speed: GameSpeed = 1;
	let resume: Exclude<GameSpeed, 0> = 1;
	const startingHour =
		member?.sheet?.hour ??
		((loaded?.day ?? 1) - 1) * HOURS_PER_DAY +
			(loaded?.hour ?? window.kinfallTestClock?.hour ?? 10);
	const clock = regionTime(startingHour);
	const gameHours = clock.hours;
	const time = clock.calendar;
	const sounds = regionSounds(
		soundtrack,
		regionDefinition.biome,
		() => time().hour,
	);
	const { events, history, journal, record } = regionJournal(
		time,
		(list) => hud.journal(list),
		(event, point) => sounds.event(event, point),
		(point) => lead().fieldCharacter.search(point),
		(list) => hud.journalScreen.refresh(list),
	);
	// Set once the camp exists below: until then no one is warmed.
	let warmth = (_index: number) => false;
	const companyHooks = {
		translator: () => translator,
		lowPreset: () => settings.graphics.preset === "low",
		changed: () => update(),
		journal,
		warm: (index: number) => warmth(index),
	};
	// A save from the baked start square (M-2005) arrives where a new game would: its places are left behind.
	const moved = loaded?.moved === true;
	const company = regionCompany(
		moved && loaded
			? loaded.company.map(({ position: _, heading: __, ...member }) => member)
			: (loaded?.company ?? newCompany(settings.startWithThree)),
		startingHour,
		gameHours,
		companyHooks,
	);
	const first = company[0];
	if (!first) throw new Error("A region session needs a company member.");
	// The roster index of the member the player controls.
	let leader = loaded?.selected ?? 0;
	// The generated Broad beyond the baked area: a new game draws its seed, a save puts back the one it kept.
	const worldSeed = loaded?.worldSeed ?? drawWorldSeed();
	// Browser tests read it here; the player never sees it outside the studio.
	canvas.dataset.worldSeed = String(worldSeed);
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
		acted: (pose, ms) =>
			view.cue(leader, pose, ms ?? (pose === "open" ? 1400 : 2400)),
		walk: (point) => {
			lead().orders.add(point, "move", false);
			record("ordered", point);
		},
		expired: (dog) => pack.bury(dog),
		stripped: (dog, { items }) =>
			pack.strip(
				dog,
				items.flatMap(({ kind, at }) =>
					typeof at === "string" ? [{ kind, slot: at }] : [],
				),
			),
		body: (box, changed) =>
			openSheet(
				bodyLoot(
					translator.formatMessage("lootCarcass"),
					box,
					(index) => (company[index] ?? lead()).fieldCharacter,
					changed,
				),
			),
	});
	let cameraKeysHeld = false;
	let cameraPointer: number | undefined;
	const releaseAttackCentre = () => view?.rig.releaseCentre();
	// A recruit joins the running company where it stands, last in the roster, with no reload.
	const recruitDog = (dog: Parameters<typeof recruitMember>[0]) => {
		const member = recruitMember(dog, gameHours(clock.elapsed()));
		const [joined] = member
			? regionCompany(
					[member],
					startingHour,
					gameHours,
					companyHooks,
					company.length,
				)
			: [];
		if (!joined) return false;
		company.push(joined);
		view.join({
			look: undefined,
			seed: joined.character?.seed,
			spawn: joined.spawn,
			orders: joined.orders,
		});
		view.dress(
			company.map(({ fieldCharacter }) => new Set(fieldCharacter.worn())),
		);
		journal((msg) => msg("hudEventRecruitJoined", { name: joined.name(msg) }), {
			x: dog.x,
			y: dog.y,
		});
		update();
		return true;
	};
	const pack = regionPackSession(company, {
		view: () => view,
		clock,
		// A new game draws its wandering bands from a world seed of its own; a save puts back the one it kept.
		seed: window.kinfallTestClock
			? window.kinfallTestClock.roamSeed
			: Math.floor(Math.random() * 2 ** 32),
		calm: window.kinfallTestClock?.calm,
		peaceful: () => settings.peaceful,
		deerManaged: (deer: Dog): boolean => residents.huntingDeer(deer),
		keepsDeer: (deer: Dog): boolean => residents.keepsDeer(deer),
		journal,
		walk: (index, point) => view?.walkToGround(point, [index]),
		pause: () => setSpeed(0),
		alertOptions: () => ({
			pauseOnFight: settings.pauseOnFight,
			jumpToAttacked: settings.jumpToAttacked,
			cameraInput: cameraKeysHeld || cameraPointer !== undefined,
		}),
		focusAttack: (point) => {
			if (point) view?.rig.centre(point, false, true);
			else releaseAttackCentre();
		},
		chosen: () => chosen(),
		menu: (title, entries, point) => hud.loot.showMenu(title, entries, point),
		translator: () => translator,
		recruit: recruitDog,
		disarmed: (index, point) => {
			const member = company[index];
			const pack = member?.fieldCharacter.pack;
			const blade = pack?.items.find(
				({ kind, at }) =>
					(kind === "sword" || kind === "knife") &&
					(at === "rightHand" || at === "leftHand" || at === "tool"),
			);
			if (member && pack && blade)
				loot.drop(blade.id, pack, point, (msg) => member.name(msg));
		},
		slain: (dog, point, items, game) => loot.leave(dog, point, items, game),
		sound: (kind, point, volume) => sounds.fight(kind, point, volume),
		floats: {
			update: (bars) => hud.floats.update(bars),
			pop: (pop) => hud.floats.pop(pop),
		},
	});
	// The campfire: lit from the wood a member gathered; it warms those beside it (docs/design/survival/camp.md).
	const camp = regionCamp({
		hours: () => gameHours(clock.elapsed()),
		wood: (index) => company[index]?.orders.member,
		places: () => view?.placements() ?? [],
		journal,
	});
	warmth = camp.warm;
	const trade = regionTrade({
		company,
		leader: () => leader,
		view: () => view,
		hud: () => hud.loot,
		translator: () => translator,
		walk: (point) => lead().orders.add(point, "move", false),
		clock: () => clock.elapsed(),
		down: (index) => pack.down(index),
		revive: (index) => pack.revive(index),
		journal,
	});
	/** Opens the company's sheets on the leader's, with a raider's body beside the backpack when one is searched. */
	function openSheet(body?: SheetLoot) {
		hud.closePanel();
		sheetOpen = true;
		const previousSpeed = speed;
		setSpeed(0);
		openCompanySheet({
			loot: body,
			translator,
			company,
			start: leader,
			sounds,
			player: view.player,
			drop: (id, pack) => loot.drop(id, pack),
			nearby: loot.nearby,
			pickUp: (id, pack) => loot.pickUp(id, pack),
			warm: (index) => camp.warm(index),
			lowQuality: isMotionReduced() || settings.graphics.preset === "low",
			closed: () => {
				sheetOpen = false;
				view.dress(
					company.map(({ fieldCharacter }) => new Set(fieldCharacter.worn())),
				);
				for (const { card } of company) card.refreshPortrait();
				setSpeed(previousSpeed);
				update();
			},
		});
	}

	/**
	 * The body lying under a screen point: a fallen hostile is no longer picked like the standing, so its loot
	 * marker, which floats just over it, stands for it.
	 */
	function lyingAt(point: MapPoint) {
		let nearest: string | undefined;
		let reach = 56;
		for (const { id, x, y } of view.lootMarkers()) {
			const away = Math.hypot(x - point.x, y + 24 - point.y);
			if (id.startsWith("carcass-") && away < reach) {
				nearest = id;
				reach = away;
			}
		}
		return nearest;
	}

	// Control group number to roster index.
	const groups = new Map<number, number>();
	let groundPoint: MapPoint | undefined;
	const actions: Parameters<typeof mountRegionHud>[3] = {
		speed: (value) => dispatch({ type: "speed", value }),
		pause: () => dispatch({ type: "pause" }),
		attach: () => dispatch({ type: "attach" }),
		centre: () => dispatch({ type: "centre" }),
		north: () => {
			releaseAttackCentre();
			view?.rig.north();
		},
		map: () => worldMap.toggle(),
		menu: () => {
			speedBeforeMenu = speed;
			setSpeed(0);
			pause.open();
			update();
		},
		pick: (index, add) => pick(index, add),
		ground: (action) => {
			if (!groundPoint) return;
			if (action === "wait" || action === "rest" || action === "lie")
				return dispatch({ type: "order", order: action });
			if (action === "examine") return;
			if (action === "campfire") {
				camp.light(leader);
				return update();
			}
			if (action === "holdHere" || action === "fallBack") {
				order = "move";
				move(groundPoint);
				pack.post(action === "fallBack");
				return update();
			}
			order = action === "go" ? "move" : action;
			move(groundPoint);
			update();
		},
		stance: (gait) => {
			dispatch({ type: "gait", gait });
			canvas.focus({ preventScroll: true });
		},
		combatStance: (stance) => {
			dispatch({ type: "fight", stance });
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
		picture: lootPicture,
	};
	let hud = mountRegionHud(
		canvas,
		translator,
		lead().character?.name,
		actions,
		updates,
	);
	const orderPaths = orderPathOverlay();
	hud.waypointLayer.prepend(orderPaths.root);
	const saving = regionSaving({
		playedBefore,
		company,
		view: () => view,
		time,
		leader: () => leader,
		worldSeed,
		camera: () => view?.rig.view(),
		game: () => ({
			// A save is made from the menu, which paused the game: keep the speed it paused.
			speed: speed === 0 ? speedBeforeMenu : speed,
			selected,
			others: [...others],
			groups: [...groups],
			pack: pack.snapshot(),
			camp: camp.snapshot(),
			...residents.snapshot(),
			explored: exploring.snapshot(),
		}),
		history: () => worldHistory.snapshot(),
		containers,
	});
	let speedBeforeMenu: GameSpeed = 1;
	let over = false;
	const pause = pauseMenu({
		resume: () => {
			setSpeed(speedBeforeMenu);
			update();
			canvas.focus({ preventScroll: true });
		},
		save: saving.save,
		settings: openSettings,
		controls: () => hud.showControls(),
		hasUnsavedProgress: saving.changed,
		status: () => ({ ...time(), savedAt: listSaves()[0]?.savedAt ?? null }),
		saves: menuSaves,
		quit: () => {
			soundtrack.save();
			location.href = "/";
		},
	});
	pause.translate(translator);
	function openSettings() {
		const onChange = () => {
			applyGraphics();
			view?.rig.setControls(settings.camera);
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
			hud.waypointLayer.prepend(orderPaths.root);
			worldMap.translate(translator);
			hud.mapKey(mapKeyLabel);
			hud.journal(events);
			hud.journalScreen.refresh(history);
			update();
			dialog.close();
			openSettings();
		};
		const dialog = settingsDialog(
			translator,
			settings,
			preferences,
			soundtrack.playlist,
			onChange,
		);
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
	const coarseWorld = generateCoarseField(worldSeed, 4);
	try {
		view = await startRegionScene(
			canvas,
			company.map(({ character, fieldCharacter, spawn, orders }) => ({
				// A recruit's figure is drawn from the raider it was, not from a chosen look.
				look:
					character && character.seed === undefined
						? characterLook({ ...character, worn: fieldCharacter.worn() })
						: undefined,
				seed: character?.seed,
				spawn,
				orders,
			})),
			isMotionReduced,
			() => settings.frameLimit,
			{
				world: coarseWorld,
				generated: createGeneratedTiles(worldSeed, coarseWorld.range),
				// What the world's motion reads (src/render/world-life.ts): the wind is drawn per game day.
				...{
					totalHours: () => gameHours(clock.elapsed()),
					rain: () => rainShare(gameHours(clock.elapsed())),
					quality: () => settings.graphics.preset,
					reducedMotion: isMotionReduced,
				},
				advance: (now, move) =>
					clock.advance(now, (delta) => {
						move(delta);
						step(delta);
					}),
				hour: () => gameHours() % HOURS_PER_DAY,
				measure: () => settings.performancePanel,
				camera: moved ? undefined : loaded?.camera,
				cameraControls: settings.camera,
				sheetOpen: () => sheetOpen,
				frame: () => frame(),
				selected: () => leader,
				event: record,
				loot: containers,
				// A new game's wild loot, drawn from a world seed of its own; a save keeps its loot.
				arrivalSeed: window.kinfallTestClock?.arrivalSeed,
				atStart: window.kinfallTestClock?.atStart,
				byWater: window.kinfallTestClock?.byWater,
				swims,
				layWildLoot: loaded?.loot
					? undefined
					: (ground, shift) => {
							const seed = Math.floor(Math.random() * 2 ** 32);
							const moved = (box: (typeof containers)[number]) => ({
								...box,
								offset: {
									x: box.offset.x + shift.x,
									y: box.offset.y + shift.y,
								},
							});
							// The loot laid by hand round the start goes with the company to where it arrives.
							containers.splice(0, containers.length, ...containers.map(moved));
							containers.push(
								...wildLoot(seed, (offset) => groundFits(offset, ground)).map(
									moved,
								),
							);
						},
			},
		);
	} catch (error) {
		console.error(error);
		hud.fail();
		return;
	}
	// The camp of a save from the baked square moves by the leader's move to the generated arrival.
	const savedLeader = loaded?.company[loaded.selected]?.position;
	const arrivedAt = view.placements()[leader]?.position;
	const session =
		moved && savedLeader && arrivedAt
			? moveSession(loaded?.session, savedLeader, arrivedAt)
			: loaded?.session;
	// A resident keeps itself by its own fire beside the arrival clearing (docs/design/npc-life.md); a load draws it again.
	const campSize = campSizeOf(worldSeed);
	/** The resident whose card shows, by its place in the camp, until another click or Escape. */
	let watched: number | undefined;
	const residents = regionResidents({
		hours: () => gameHours(clock.elapsed()),
		site: residentSite(
			view.resident.clearing,
			view.resident.walkable,
			campSize,
		),
		size: campSize,
		world: lootPlants(
			containers,
			view.resident.start,
			pack.hostiles,
			{
				animals: pack.huntingAnimals,
				wind: (hours) => windAt(hours).direction,
				depth: view.depth,
				died: (index, deer, hours) => loot.leave(index, deer, [], true, hours),
				take: loot.takeGame,
			},
			view.depth,
		),
		saved: session,
		savedOlder: session?.resident,
		company: () => view?.placements()[leader]?.position,
		// Dead, it lies as a raider's body would: searched, its things taken, and kept by the save with the loot.
		died: (at, items, index, name) => {
			loot.leave(residentBody + index, at, items);
			journal(
				(msg) =>
					msg("hudEventDied", {
						name: msg(residentNameKeys[name] ?? "residentName0"),
					}),
				at,
			);
		},
		changed: (event, at) => {
			if (event.kind === "stock") {
				const message = {
					wood: "hudEventCampOutOfWood",
					food: "hudEventCampOutOfFood",
					both: "hudEventCampOutOfSupplies",
				} as const;
				journal((msg) => msg(message[event.supply]), at);
				return;
			}
			const nameKey = residentNameKeys[event.name] ?? "residentName0";
			if (event.kind === "huntEscaped" || event.kind === "huntReturned") {
				journal((msg) => {
					const name = msg(nameKey);
					return event.kind === "huntEscaped"
						? msg("hudEventCampHuntEscaped", { name })
						: msg("hudEventCampHuntReturned", { name, rations: event.rations });
				}, at);
				return;
			}
			const roleKey = event.role && residentRoleKeys[event.role];
			journal(
				(msg) =>
					roleKey
						? msg("hudEventCampRole", {
								name: msg(nameKey),
								role: msg(roleKey),
							})
						: msg("hudEventCampDutyRelieved", { name: msg(nameKey) }),
				at,
			);
		},
		starving: (name) => {
			const place = view?.placements()[leader]?.position;
			if (place)
				journal(
					(msg) =>
						msg("hudEventStarving", {
							name: msg(residentNameKeys[name] ?? "residentName0"),
						}),
					place,
				);
		},
	});
	// The people of the world's thousand years of history, who become characters near the player (region-history.ts).
	const worldHistory = regionHistory({
		worldSeed,
		saved: loaded?.history,
		// Dead, a history resident lies as the camp's own would: searched, its things taken, kept with the loot.
		fell: (index, at, items) => loot.leave(residentBody + index, at, items),
		hours: () => gameHours(clock.elapsed()),
		player: () => view?.placements()[leader]?.position,
	});
	// What the company has walked of the Broad and which places it has reached: only the members who stand count.
	const exploring = regionExploring({
		saved: loaded?.session?.explored,
		walkers: () =>
			view
				.placements()
				.filter((_, index) => !company[index]?.orders.down)
				.map(({ position }) => position),
		journal,
		places: placesOf(worldSeed),
	});
	// The map of the Broad: the picture of what the company has walked, with the company and its fire on it.
	const mapWhere: MapWhere = { heading: 0 };
	let mapKeyLabel = "";
	const worldMap = worldMapSession({
		translator,
		seed: worldSeed,
		knowledge: exploring.knowledge,
		revealMap: () => settings.revealMap,
		settlements: (all) => worldHistory.named(all),
		where: () => {
			const at = view?.placements()[leader];
			mapWhere.company = at?.position;
			mapWhere.heading = at?.heading ?? 0;
			mapWhere.fire = camp.shown().at;
			const ears = view?.listener();
			mapWhere.camera = ears
				? cameraOnMap(
						ears,
						fieldOfView,
						canvas.clientWidth / Math.max(1, canvas.clientHeight),
					)
				: undefined;
			return mapWhere;
		},
		keyCode: () => settings.keys.map,
		returnFocus: () => canvas.focus({ preventScroll: true }),
		keyLabelChanged: (label) => {
			mapKeyLabel = label;
			hud.mapKey(label);
		},
	});
	function update() {
		if (!view) return;
		const body = lead().card.condition();
		const stats = view.stats();
		const msg = translator.formatMessage;
		hud.combat(combatState(pack, chosen()));
		hud.inspect(inspectedHostile(pack.inspected()?.dog, company, msg));
		hud.update({
			needs: body.needs,
			wound: body.wound,
			loyalty: body.loyalty,
			exposure: body.exposure,
			portrait: lead().card.portrait,
			name: lead().name(msg),
			roster: companyRoster(company, msg, new Set(chosen()), pack),
			speed,
			selection: { count: chosen().length, feminine: isWoman(lead()) },
			aiming,
			stance: lead().orders.gait,
			attached: view.rig.attached,
			yaw: view.rig.yaw,
			binding: settings.keys.centre,
			stats: {
				...stats,
				task: pack.order(leader) ?? stats.task,
				mind: body.mind,
				health: body.worst,
			},
		});
	}
	/** Hands control to the member at `index`, and selects them. */
	function pick(index: number, add = false) {
		if (!company[index] || company[index].orders.down) return;
		if (add && selected) others.add(leader);
		else others.clear();
		others.delete(index);
		leader = index;
		select(true, true);
	}
	const chosen = () => chosenMembers(leader, selected, others, company);
	/** The chosen members who take an order: a recruit low in loyalty and morale refuses it, and the journal says so. */
	const heeding = () =>
		chosen().filter((index) => {
			const member = company[index];
			const body = member?.fieldCharacter;
			if (!member || !body || heeds(body.loyalty(), body.needs().morale))
				return true;
			const place = view.placements()[index];
			if (place)
				journal(
					(msg) => msg("hudEventRefusesOrder", { name: member.name(msg) }),
					place.position,
				);
			return false;
		});
	function group(list: number[], add: boolean) {
		if (!list.length) return select(false, add);
		if (!(add && selected)) others.clear();
		for (const index of list) others.add(index);
		if (!list.includes(leader)) leader = list[0] ?? leader;
		select(true, true);
	}
	function select(value: boolean, add = false) {
		// Selecting a member lets go of a selected object.
		if (value) hud.loot.select();
		selected = value || (add && selected);
		if (!selected || !add) others.clear();
		aiming = false;
		view.select(chosen());
		update();
	}
	function move(point: MapPoint, queue = false) {
		if (!selected) return;
		loot.cancel();
		trade.cancel();
		// A move replaces any combat order under way.
		for (const index of chosen()) pack.release(index);
		const travel =
			order === "wait" || order === "rest" || order === "lie" ? "move" : order;
		if (view.walkTo(point, travel, queue, heeding())) {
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
	let clockSpeed: GameSpeed | typeof SLEEP_SPEED = 1;
	function pace() {
		// Sleep speed waits until everyone is down on the ground, so the move down plays at its pace.
		const asleep = company.every(
			({ orders }) => (orders.resting && !orders.settling) || orders.down,
		);
		const next = speed && asleep ? SLEEP_SPEED : speed;
		if (next === clockSpeed) return;
		clock.setSpeed(next);
		clockSpeed = next;
	}
	function dispatch(action: FordAction) {
		if (!view) return;
		if (action.type === "camera")
			cameraKeysHeld = Boolean(action.x || action.y || action.turn);
		if (driveFieldCamera(view.rig, action, canvas.clientHeight, view.player)) {
			if (action.type !== "camera" || cameraKeysHeld) releaseAttackCentre();
			update();
			return;
		}
		switch (action.type) {
			case "map":
				worldMap.toggle();
				break;
			case "attach":
				releaseAttackCentre();
				view.rig.toggleAttached(view.player());
				break;
			case "pause":
				setSpeed(speed === 0 ? resume : 0);
				break;
			case "performance":
				settings.performancePanel = !settings.performancePanel;
				saveSettings(settings);
				return;
			case "speed":
				setSpeed(action.value);
				break;
			case "selectAll":
				return group(livingMembers(company), false);
			case "group":
				// Unassigned, a number key picks the member on that roster tile.
				if (!action.assign)
					return pick(groups.get(action.number) ?? action.number - 1);
				if (selected) groups.set(action.number, leader);
				else groups.delete(action.number);
				return;
			case "box":
				return group(
					membersInside(view.markers(), action, company),
					action.add,
				);
			case "select": {
				if (aiming) {
					move(action.point, action.add);
					break;
				}
				// The body under the pointer, the nearest of the members and the hostiles.
				const members = view.markers();
				const nearest = bodyAt(
					action.point,
					[...members, ...view.dogMarkers()].map(({ body }) => body),
					pawnPickRadius,
				);
				const hit = nearest < members.length ? nearest : -1;
				// Nothing alive under the pointer: the object there is selected, and a click on nothing lets go of it.
				hud.loot.select(
					nearest < 0
						? (view.lootAt(action.point) ?? lyingAt(action.point))
						: undefined,
				);
				// A resident under the pointer, with no member or hostile in front of it, is looked at like a hostile.
				const folk = view.resident.markers();
				const near = bodyAt(
					action.point,
					folk.map(({ body }) => body),
					pawnPickRadius,
				);
				watched = nearest < 0 && near >= 0 ? folk[near]?.index : undefined;
				if (watched !== undefined) {
					hud.loot.select(undefined);
					pack.inspect(undefined);
					break;
				}
				// A hostile is only looked at: the members stay selected and get no order.
				const dog = nearest >= members.length ? nearest - members.length : -1;
				pack.inspect(dog < 0 ? undefined : dog);
				if (dog >= 0) break;
				if (hit < 0) return select(false, action.add);
				pick(hit, action.add);
				if (action.double) view.rig.centre(view.player());
				return;
			}
			case "command": {
				// Held on a person of a settlement: ask them to join the company when the lead stands near.
				if (action.hold) {
					const folk = view.resident
						.markers()
						.filter(({ index }) => index >= 1000);
					const near = bodyAt(
						action.point,
						folk.map(({ body }) => body),
						pawnPickRadius,
					);
					const asked = near >= 0 ? folk[near]?.index : undefined;
					const lead = view.placements()[leader]?.position;
					const there = worldHistory
						.views()
						.find(({ index }) => index === asked);
					if (
						asked !== undefined &&
						lead &&
						there &&
						Math.hypot(there.x - lead.x, there.y - lead.y) < 12
					) {
						const { formatMessage: msg } = translator;
						hud.loot.showMenu(
							msg("combatRecruit"),
							[
								[
									msg("combatRecruit"),
									() => {
										const person = worldHistory.recruit(asked);
										if (person) recruitDog(person);
									},
								],
							],
							action.point,
						);
						break;
					}
				}
				// The thing under the pointer, as its hover cursor shows it; the nearer of two overlapping bodies.
				const choice = rightClick(
					view.target(action.point)?.key ?? lyingAt(action.point),
					{
						leader,
						selected,
						queue: action.queue,
					},
				);
				if (choice.type === "member")
					return action.hold
						? trade.menu(choice.index, action.point)
						: trade.act(choice.index);
				if (choice.type === "attack")
					return action.hold
						? pack.menu(choice.dog, action.point)
						: pack.attack(choice.dog);
				if (choice.type === "loot")
					return action.hold
						? hud.loot.showContext(choice.id, action.point)
						: hud.loot.runDefault(choice.id);
				if (!action.hold && settings.teleport) {
					// Developer mode: the lead steps to the point at once, so the tiles around it load.
					const there = view.teleportTo(action.point, [leader]);
					if (there) view.rig.centre(there, false, true);
					return;
				}
				if (!action.hold) return move(action.point, action.queue);
				if (!selected) return;
				groundPoint = action.point;
				hud.ground.show(
					action.point,
					undefined,
					new Set([
						...groundDefaults,
						...(camp.canLight(leader) ? (["campfire"] as const) : []),
					]),
				);
				break;
			}
			case "fight":
				for (const index of heeding()) pack.setStance(index, action.stance);
				break;
			case "gait":
				for (const index of chosen())
					company[index]?.orders.setGait(action.gait);
				break;
			case "order":
				if (!selected) return;
				order = action.order;
				aiming = order !== "wait" && order !== "rest" && order !== "lie";
				if (order === "wait") view.wait(heeding());
				if (order === "rest") view.rest(heeding());
				if (order === "lie") view.lie(heeding());
				break;
			case "sheet":
				openSheet();
				break;
			case "journal":
				hud.journalScreen.toggle(history);
				break;
			case "cancel":
				if (hud.closePanel()) return;
				if (watched !== undefined) {
					watched = undefined;
					break;
				}
				if (hud.loot.selected) {
					hud.loot.select();
					break;
				}
				if (pack.inspected()) {
					pack.inspect();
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
	if (loaded) {
		// Orders toward the places left behind are dropped with them.
		if (!moved)
			loaded.company.forEach((saved, index) => {
				if (saved.orders) company[index]?.orders.restore(saved.orders);
			});
		const game = session;
		if (game) {
			pack.restore(game.pack ?? {});
			camp.restore(game.camp);
			selected = game.selected === true;
			for (const index of game.others ?? [])
				if (company[index]) others.add(index);
			for (const [number, index] of game.groups ?? [])
				if (company[index]) groups.set(number, index);
			if (game.selected) view.select(chosen());
			if (game.speed !== speed) setSpeed(game.speed);
		}
		saving.settle();
	}
	clock.start();
	// The fresh clock runs at speed 1: give it the speed a save restored (a game saved paused loads paused).
	if (clockSpeed !== 1) clock.setSpeed(clockSpeed);
	if (moved) journal((msg) => msg("hudEventMoved"), view.player());
	else record("arrived", view.player());
	for (const { card } of company) card.refreshPortrait();
	let companyLost = false;
	// Browser tests only: once the history has run, put the lead beside its nearest settlement and say where things stand.
	let historyVisited = false;
	// The settlement the lead was put beside, and how far it was from the arrival: fixed once chosen.
	let historyTarget: { camp: number; at: MapPoint; from: number } | undefined;
	function historyProbe() {
		if (!window.kinfallTestClock?.atHistory) return;
		const here = view?.placements()[leader]?.position;
		const wanted = window.kinfallTestClock?.atHistory;
		const chosen =
			here &&
			(wanted === "far"
				? worldHistory.farthest(here)
				: typeof wanted === "string"
					? worldHistory.nearestKind(wanted, here)
					: worldHistory.nearestTo(here));
		const near = historyTarget ?? chosen;
		canvas.dataset.historyFrames = String(
			Number(canvas.dataset.historyFrames ?? 0) + 1,
		);
		if (!view || !here || !near) return;
		if (!historyVisited) {
			historyVisited = true;
			historyTarget = {
				...near,
				from: Math.round(Math.hypot(near.at.x - here.x, near.at.y - here.y)),
			};
			// Beside the place, not on its fire, so the buildings are in view.
			const there = view.placeAt({ x: near.at.x + 12, y: near.at.y + 8 }, [
				leader,
			]);
			// The free camera stays where it was: bring it to the lead, as the developer teleport does.
			// A camp's people stand round its fire: look at the fire, not at the lead.
			view.rig.centre(
				wanted === "camp" ? view.placeAt(near.at, []) : there,
				false,
				true,
			);
		}
		canvas.dataset.historyProbe = JSON.stringify({
			settlement: near,
			// Metres from the arrival to the settlement, as it was when the lead was put there.
			fromArrival: historyTarget?.from,
			player: here,
			materialised: worldHistory.materialised().length,
			// The settlements named on the map so far (those the lead came near), for the map capture.
			named: worldHistory.named(false).map(({ name }) => name),
			// History people drawn within 30 m of the lead: what the capture must show.
			folk: worldHistory
				.views()
				.filter((one) => Math.hypot(one.x - here.x, one.y - here.y) < 30)
				.length,
			// Where the drawn history people are on screen (pixels), from the same markers a click uses.
			onScreen: view.resident
				.markers()
				.filter(({ index }) => index >= 1000)
				.flatMap(({ index, body }) => {
					const part = body.parts[0];
					return part
						? [
								{
									index,
									x: Math.round((part.a.x + part.b.x) / 2),
									y: Math.round((part.a.y + part.b.y) / 2),
								},
							]
						: [];
				}),
			pieces: view.places.count(),
			look: view.places.look(),
		});
	}
	function step(delta: number) {
		camp.frame();
		exploring.frame();
		residents.step();
		worldHistory.step();
		historyProbe();
		loot.step(gameHours());
		trade.frame();
		pack.step(delta);
		companyLost = watchCompany(company, journal, view.placements);
		if (lead().orders.down)
			pick(company.findIndex(({ orders }) => !orders.down));
		pace();
	}
	step(0);
	// The wild loot of the whole map, drawn from the world seed round the leader as they walk.
	const stream = wildStream(containers, {
		seed: worldSeed,
		view: () => view,
		leader: () => view?.placements()[leader]?.position,
		fits: (offset) => (view ? groundFits(offset, view.lootGround) : false),
		report: (info) => {
			canvas.dataset.wildLoot = JSON.stringify(info);
		},
	});
	let performancePaint = -Infinity;
	// The seed and the camera of this frame, for the developer panel (ui/view-line.ts).
	const viewState = () => {
		const { position, target } = view.listener();
		return { seed: worldSeed, camera: position, target };
	};
	function paint() {
		const now = performance.now();
		const elapsed = clock.elapsed();
		const current = time(elapsed);
		preferences.setGameHour(current.hour);
		hud.clock(
			current,
			elapsed,
			clock.paintedSample(),
			raining(gameHours(elapsed)),
		);
		const fire = camp.shown();
		view.campfire(fire.at, fire.lit, gameHours(elapsed) % HOURS_PER_DAY);
		view.places.show(worldHistory.places());
		const folk = [...residents.views(), ...worldHistory.views()];
		view.resident.show(
			folk,
			gameHours(elapsed) % HOURS_PER_DAY,
			isMotionReduced(),
		);
		const watching = folk.find(({ index }) => index === watched);
		hud.inspectResident(watching && inspectedResident(watching));
		update();
		hud.waypoints(orderPaths.update(view.waypoints(chosen())));
		loot.paint();
		stream.frame();
		pack.paint(clock.visualTime());
		if (companyLost && !over) {
			// The clock keeps running behind the end screen so the fall plays out.
			over = true;
			showGameOver(
				translator,
				time().day,
				listSaves().length > 0,
				soundtrack.save,
			);
		}
		worldMap.frame();
		sounds.frame(
			view,
			gameHours(elapsed) % HOURS_PER_DAY,
			pack.threat(),
			windAt(gameHours(elapsed)).strength,
			rainShare(gameHours(elapsed)),
		);
		if (!settings.performancePanel || now - performancePaint >= 250) {
			hud.performance(
				settings.performancePanel,
				settings.performancePanel ? view.timing() : undefined,
				settings.performancePanel ? viewState() : undefined,
			);
			performancePaint = settings.performancePanel ? now : -Infinity;
		}
	}
	frame = paint;
	bindFordInput(
		canvas,
		dispatch,
		(start, end) => hud.box(start, end),
		settings.keys,
	);
	canvas.addEventListener("pointerdown", (event) => {
		if (
			canvas.hasPointerCapture(event.pointerId) &&
			(event.button === 1 ||
				event.button === 2 ||
				(event.button === 0 && event.altKey))
		)
			cameraPointer = event.pointerId;
	});
	canvas.addEventListener("lostpointercapture", (event) => {
		if (cameraPointer === event.pointerId) cameraPointer = undefined;
	});
	canvas.focus({ preventScroll: true });
}
