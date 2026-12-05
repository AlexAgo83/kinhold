import { fieldItems } from "../../content/field-inventory";
import type { LootContainer } from "../../content/region-loot";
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
import { itemLabels } from "../ui/character-sheet-inventory";
import type { LootAction, LootMarker, lootHud } from "../ui/loot-hud";
import type { JournalEntry } from "../ui/region-hud-panels";

type LootView = {
	lootMarkers(): (Omit<LootMarker, "kind" | "item"> & { id: string })[];
	lootNear(id: string): boolean;
	lootPosition(id: string): MapPoint | undefined;
	player(): MapPoint;
	removeLoot(id: string): void;
	interact(id: string, action: "open" | "search" | "carry" | "examine"): void;
};

const size = (item: { kind: string }, rotated?: boolean) =>
	itemSize(itemDefinition(fieldItems, item.kind), rotated);

/** Opening, searching and picking up loot, walking there first when it is out of reach. */
export function regionLootSession(
	containers: LootContainer[],
	pack: Inventory,
	packLimit: () => number,
	session: {
		view: () => LootView;
		hud: () => ReturnType<typeof lootHud>;
		translator: () => Translator;
		journal(message: JournalEntry["message"], point: MapPoint): void;
		searched(point: MapPoint): void;
		walk(point: MapPoint): void;
	},
) {
	let pending: { id: string; action: LootAction } | undefined;
	let opened: string | undefined;
	const itemName = (msg: Translator["formatMessage"], kind: string) =>
		msg(itemLabels[kind]?.[0] ?? "sheetBackpack");

	function emptied(box: LootContainer) {
		if (box.kind === "chest" || box.inventory.items.length) return;
		containers.splice(containers.indexOf(box), 1);
		session.view().removeLoot(box.id);
		if (opened === box.id) session.hud().panel.close();
	}

	function take(box: LootContainer, point: MapPoint) {
		const item = box.inventory.items[0];
		if (!item) return;
		const moved = transferItem(box.inventory, pack, fieldItems, item.id);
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
					box.kind === "item" && first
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
		if (action === "search") session.searched(point);
		if (box.kind === "chest") view.interact(id, "open");
		session.journal(
			(msg) =>
				msg(
					box.kind === "bag"
						? "hudEventSearchBag"
						: action === "search"
							? "hudEventSearch"
							: "hudEventOpen",
				),
			point,
		);
		open(box);
	}

	return {
		act,
		frame() {
			const view = session.view();
			session.hud().update(
				view.lootMarkers().flatMap((marker) => {
					const box = containers.find((entry) => entry.id === marker.id);
					return box
						? [
								{
									...marker,
									kind: box.kind,
									item: box.inventory.items[0]?.kind,
								},
							]
						: [];
				}),
			);
			if (pending && view.lootNear(pending.id)) {
				const { id, action } = pending;
				pending = undefined;
				act(id, action);
			}
			// Walking away closes the panel.
			if (opened && session.hud().panel.open && !view.lootNear(opened))
				session.hud().panel.close();
			if (!session.hud().panel.open) opened = undefined;
		},
		cancel() {
			pending = undefined;
		},
	};
}
