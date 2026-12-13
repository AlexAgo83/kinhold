import { fieldItems } from "../../content/field-inventory";
import {
	bushRegrowth,
	carcass,
	crop,
	gameCarcass,
	grows,
	type LootContainer,
	type LootPiece,
	lyingBody,
	skinCarcass,
	skinHours,
} from "../../content/region-loot";
import { type Fruit, fruitOf } from "../render/bush-variation";
import { REAL_MILLISECONDS_PER_HOUR as realMsPerHour } from "../sim/game-clock";
import {
	carriedGrams,
	type Inventory,
	itemDefinition,
	itemSize,
	moveItem,
	transferItem,
} from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import type { Translator } from "../ui/catalogs/format-message";
import { itemLabels } from "../ui/item-labels";
import type { LootAction, LootMarker, lootHud } from "../ui/loot-hud";
import type { JournalEntry } from "../ui/region-hud-panels";
import type { groundFits } from "./region-wild-loot";

type LootView = {
	lootMarkers(): (Omit<LootMarker, "kind" | "item"> & { id: string })[];
	lootNear(id: string): boolean;
	lootPosition(id: string): MapPoint | undefined;
	player(): MapPoint;
	removeLoot(id: string): void;
	/** Shows or hides a plant's crop. */
	lootRipe(id: string, fruit: Fruit): void;
	/** Lays a loose item at the character's feet; returns its offset from the region start. */
	placeLoot(
		id: string,
		item: string,
		spot?: MapPoint,
		kind?: LootContainer["kind"],
	): MapPoint;
	/** Where the region starts on the map. */
	regionStart: MapPoint;
	/** The ground its loot may lie on, in metres from the region start. */
	lootGround: Parameters<typeof groundFits>[1];
	interact(id: string, action: "open" | "search" | "carry" | "examine"): void;
};

/** Items dropped within this many metres of a pile join it. */
const pileReach = 1.2;

const size = (item: { kind: string }, rotated?: boolean) =>
	itemSize(itemDefinition(fieldItems, item.kind), rotated);

/**
 * Keeps each item id in one place, the packs first: a save that already holds the same id twice
 * (in the pack and on the ground, or twice in one inventory) loads with the copies removed.
 */
export function uniqueItems(packs: Inventory[], containers: LootContainer[]) {
	const seen = new Set<string>();
	for (const { items } of [
		...packs,
		...containers.map((box) => box.inventory),
	]) {
		const kept = items.filter(({ id }) => !seen.has(id) && seen.add(id));
		items.splice(0, items.length, ...kept);
	}
}

/** Opening, searching and picking up loot, walking there first when it is out of reach. */
export function regionLootSession(
	containers: LootContainer[],
	/** The member loot goes to: the one the player controls. */
	carrier: () => { pack: Inventory; packLimit: () => number },
	session: {
		view: () => LootView;
		hud: () => ReturnType<typeof lootHud>;
		translator: () => Translator;
		journal(message: JournalEntry["message"], point: MapPoint): void;
		searched(point: MapPoint): void;
		/** The carrier kneels to search a body or bag, or lifts a chest's lid. */
		acted?(pose: "kneel" | "open", ms?: number): void;
		walk(point: MapPoint): void;
		/** A carcass left the field: the dog it came from is gone with it. */
		expired?(dog: number): void;
		/** A raider's body lost or gained a worn piece: what it wears now. */
		stripped?(dog: number, inventory: Inventory): void;
		/** Opens a raider's body beside the carrier's backpack, in the inventory window; `changed` after each move. */
		body?(box: LootContainer, changed: () => void): void;
	},
) {
	let pending: { id: string; action: LootAction } | undefined;
	let skinning: { id: string; ends: number } | undefined;
	let opened: string | undefined;
	let hour = 0;
	const itemName = (msg: Translator["formatMessage"], kind: string) =>
		msg(itemLabels[kind]?.[0] ?? "sheetBackpack");

	const bare = (box: LootContainer) =>
		box.kind === "herbs"
			? "hudEventExamineHerbsBare"
			: "hudEventExamineBushBare";

	function emptied(box: LootContainer) {
		if (box.dog !== undefined && lyingBody(box))
			session.stripped?.(box.dog, box.inventory);
		if (grows(box)) {
			const bare = !box.inventory.items.length;
			if (bare && box.regrowsAt === undefined)
				box.regrowsAt = hour + bushRegrowth;
			if (!bare) delete box.regrowsAt;
			return;
		}
		if (box.kind === "chest" || lyingBody(box) || box.inventory.items.length)
			return;
		containers.splice(containers.indexOf(box), 1);
		session.view().removeLoot(box.id);
		if (opened === box.id) session.hud().panel.close();
	}

	function take(box: LootContainer, point: MapPoint) {
		const { pack } = carrier();
		const item = box.inventory.items[0];
		if (!item) {
			if (grows(box)) session.journal(bare(box), point);
			return;
		}
		// A plant is picked clean in one go, as far as the pack has room.
		const picked = grows(box) ? [...box.inventory.items] : [item];
		const moved = picked.filter(({ id }) =>
			transferItem(box.inventory, pack, fieldItems, id),
		).length;
		session.journal(
			(msg) =>
				msg(moved ? "hudEventTook" : "hudEventPackFull", {
					item: itemName(msg, item.kind),
				}),
			point,
		);
		if (moved) emptied(box);
	}

	function open(box: LootContainer) {
		if (lyingBody(box) && session.body)
			return session.body(box, () => emptied(box));
		const { pack, packLimit } = carrier();
		opened = box.id;
		const { formatMessage: msg, locale } = session.translator();
		const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
		const panel = session.hud().panel;
		panel.show({
			title: session.hud().name(box.id),
			box: { ...box.inventory, size },
			pack: {
				...pack,
				size,
				load: () =>
					msg("lootLoad", {
						weight: number.format(carriedGrams(pack, fieldItems) / 1000),
						limit: number.format(packLimit() / 1000),
					}),
			},
			place(id, to, at) {
				const source = box.inventory.items.some((item) => item.id === id)
					? box.inventory
					: pack;
				const target = to === "pack" ? pack : box.inventory;
				const done =
					source === target
						? Boolean(at) && moveItem(target, fieldItems, id, at ?? "pack")
						: transferItem(source, target, fieldItems, id, at);
				if (done) emptied(box);
				return done;
			},
			takeAll() {
				for (const item of [...box.inventory.items])
					transferItem(box.inventory, pack, fieldItems, item.id);
				// What does not fit stays on the body, and the journal says so.
				const left = box.inventory.items[0];
				const point = session.view().lootPosition(box.id);
				if (left && point)
					session.journal(
						(msg) =>
							msg("hudEventPackFull", { item: itemName(msg, left.kind) }),
						point,
					);
				emptied(box);
			},
		});
	}

	function act(id: string, action: LootAction) {
		const box = containers.find((entry) => entry.id === id);
		const view = session.view();
		const point = view.lootPosition(id);
		if (!box || !point) return;
		if (action === "examine") {
			const first = box.inventory.items[0];
			session.journal(
				(msg) =>
					grows(box)
						? msg(
								!first
									? bare(box)
									: box.kind === "herbs"
										? "hudEventExamineHerbs"
										: "hudEventExamineBush",
							)
						: box.kind === "item" && first
							? msg(itemLabels[first.kind]?.[1] ?? "hudEventExamine")
							: msg(
									box.kind === "bag" ? "hudEventExamineBag" : "hudEventExamine",
								),
				point,
			);
			return;
		}
		if (action === "carry") {
			view.interact(id, "carry");
			session.journal("hudEventCarry", point);
			return;
		}
		if (!view.lootNear(id)) {
			pending = { id, action };
			const player = view.player();
			const away = Math.hypot(player.x - point.x, player.y - point.y) || 1;
			// Stop a metre short, on the side the character comes from.
			session.walk({
				x: point.x + ((player.x - point.x) / away) * 1.2,
				y: point.y + ((player.y - point.y) / away) * 1.2,
			});
			return;
		}
		if (action === "take") return take(box, point);
		if (action === "skin") return box.skin ? skin(box, point) : open(box);
		if (action === "search") session.searched(point);
		if (box.kind === "chest") view.interact(id, "open");
		session.acted?.(box.kind === "chest" ? "open" : "kneel");
		session.journal(
			(msg) =>
				msg(
					box.kind === "bag"
						? "hudEventSearchBag"
						: box.kind === "carcass"
							? "hudEventSearchBody"
							: action === "search"
								? "hudEventSearch"
								: "hudEventOpen",
				),
			point,
		);
		open(box);
	}

	/**
	 * Drops an item from a pack, the carrier's by default, onto the ground: onto the pile at the character's feet,
	 * or a new one. Given a point and its owner's name, a blade knocked from a hand falls there instead.
	 */
	function drop(
		id: string,
		pack = carrier().pack,
		at?: MapPoint,
		owner?: (msg: Translator["formatMessage"]) => string,
	) {
		const item = pack.items.find((entry) => entry.id === id);
		if (!item) return false;
		const view = session.view();
		const here = at ?? view.player();
		const pile = containers.find((box) => {
			const point = box.id.startsWith("ground-") && view.lootPosition(box.id);
			return (
				point &&
				Math.hypot(point.x - here.x, point.y - here.y) <= pileReach &&
				transferItem(pack, box.inventory, fieldItems, id)
			);
		});
		if (!pile) {
			const { width, height } = itemDefinition(fieldItems, item.kind);
			const inventory: Inventory = {
				width: Math.max(6, width, height),
				height: Math.max(4, width, height),
				items: [],
			};
			if (!transferItem(pack, inventory, fieldItems, id)) return false;
			const taken = new Set(containers.map((box) => box.id));
			let next = 1;
			while (taken.has(`ground-${next}`)) next++;
			const box = `ground-${next}`;
			containers.push({
				id: box,
				kind: "item",
				offset: view.placeLoot(box, item.kind, at, "item"),
				inventory,
			});
		}
		session.journal(
			(msg) =>
				owner
					? msg("hudEventDisarmed", {
							name: owner(msg),
							item: itemName(msg, item.kind),
						})
					: msg("hudEventDropped", { item: itemName(msg, item.kind) }),
			here,
		);
		return true;
	}

	/** The ground piles within reach of the controlled character. */
	function piles() {
		const view = session.view();
		const here = view.player();
		return containers.filter((box) => {
			const point = box.id.startsWith("ground-") && view.lootPosition(box.id);
			return (
				point && Math.hypot(point.x - here.x, point.y - here.y) <= pileReach
			);
		});
	}

	/** Picks an item off a pile within reach into a pack, the carrier's by default. */
	function pickUp(id: string, pack = carrier().pack) {
		const box = piles().find(({ inventory }) =>
			inventory.items.some((item) => item.id === id),
		);
		const item = box?.inventory.items.find((entry) => entry.id === id);
		if (!box || !item || !transferItem(box.inventory, pack, fieldItems, id))
			return false;
		session.journal(
			(msg) => msg("hudEventTook", { item: itemName(msg, item.kind) }),
			session.view().player(),
		);
		emptied(box);
		return true;
	}

	/** Leaves the body of a slain dog where it fell, with its meat; a deer's, whole, to be skinned. */
	function leave(
		dog: number,
		point: MapPoint,
		items?: readonly LootPiece[],
		game = false,
		at = hour,
	) {
		const id = `carcass-${dog}-${Math.floor(at)}`;
		if (containers.some((box) => box.id === id)) return;
		const offset = session.view().placeLoot(id, "meat", point);
		containers.push(
			game
				? gameCarcass(id, dog, offset, at)
				: carcass(id, dog, offset, at, items),
		);
	}

	/** Kneels over a deer's body for `skinHours`; walking off breaks it, and the cuts then lie ready. */
	function skin(box: LootContainer, point: MapPoint) {
		skinning = { id: box.id, ends: hour + skinHours };
		session.acted?.("kneel", skinHours * realMsPerHour);
		session.journal((msg) => msg("hudEventSkinning"), point);
	}
	function skinFrame() {
		if (!skinning) return;
		const view = session.view();
		const box = containers.find((entry) => entry.id === skinning?.id);
		const point = view.lootPosition(skinning.id);
		if (!box || !point || !view.lootNear(box.id)) {
			skinning = undefined;
			if (point) session.journal((msg) => msg("hudEventSkinBroken"), point);
			return;
		}
		if (hour < skinning.ends) return;
		skinning = undefined;
		const cut = skinCarcass(box);
		containers.splice(containers.indexOf(box), 1, cut);
		session.journal((msg) => msg("hudEventSkinned"), point);
		open(cut);
	}

	return {
		act,
		drop,
		pickUp,
		/** The items lying on the ground within reach, for the sheet's Nearby tab. */
		nearby: () => piles().flatMap(({ inventory }) => inventory.items),
		leave,
		takeGame(dog: number) {
			const index = containers.findIndex((box) => box.dog === dog);
			const box = containers[index];
			if (!box?.skin) return false;
			containers.splice(index, 1);
			session.view().removeLoot(box.id);
			if (skinning?.id === box.id) skinning = undefined;
			if (opened === box.id) session.hud().panel.close();
			return true;
		},
		/** Advances resource deadlines and actions at the current game hour. */
		step(now: number) {
			hour = now;
			const view = session.view();
			for (const box of [...containers])
				if (box.expiresAt !== undefined && now >= box.expiresAt) {
					containers.splice(containers.indexOf(box), 1);
					view.removeLoot(box.id);
					if (opened === box.id) session.hud().panel.close();
					if (box.dog !== undefined) session.expired?.(box.dog);
				} else if (
					grows(box) &&
					box.regrowsAt !== undefined &&
					now >= box.regrowsAt
				) {
					box.inventory = crop(box.id, box.kind, now);
					delete box.regrowsAt;
					if (opened === box.id) session.hud().panel.close();
				}
			if (pending && view.lootNear(pending.id)) {
				const { id, action } = pending;
				pending = undefined;
				act(id, action);
			}
			skinFrame();
			// Walking away closes the panel.
			if (opened && session.hud().panel.open && !view.lootNear(opened))
				session.hud().panel.close();
			if (!session.hud().panel.open) opened = undefined;
		},
		paint() {
			const view = session.view();
			for (const box of containers)
				if (grows(box))
					view.lootRipe(
						box.id,
						fruitOf(
							box.inventory.items.length,
							box.regrowsAt,
							hour,
							bushRegrowth,
						),
					);
			const byId = new Map(containers.map((box) => [box.id, box]));
			session.hud().update(
				view.lootMarkers().flatMap((marker) => {
					const box = byId.get(marker.id);
					return box
						? [
								{
									...marker,
									kind: box.kind,
									item: box.inventory.items[0]?.kind,
									count: box.inventory.items.length,
									regrowing: box.regrowsAt !== undefined,
									skin: box.skin,
								},
							]
						: [];
				}),
			);
		},
		frame(now: number) {
			this.step(now);
			this.paint();
		},
		cancel() {
			pending = undefined;
		},
	};
}
