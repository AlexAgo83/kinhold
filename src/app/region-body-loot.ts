import { fieldItems } from "../../content/field-inventory";
import type { LootContainer } from "../../content/region-loot";
import {
	canMove,
	carriedGrams,
	firstFit,
	type Inventory,
	itemDefinition,
	itemSize,
	moveItem,
	rotateItem,
	slots,
	sortItems,
	transferItem,
} from "../sim/inventory";
import type { SheetLoot } from "../ui/character-sheet-model";
import { itemCategory } from "./field-character-session";

/**
 * A raider's body opened in the inventory window: what it wears in its slots and carries in its pack, moved to and
 * from a member's backpack by drag and drop. An item goes into the backpack only while the member can carry it.
 */
export function bodyLoot(
	name: string,
	box: LootContainer,
	member: (index: number) => { pack: Inventory; packLimit: () => number },
	changed: () => void,
): SheetLoot {
	const { inventory } = box;
	const found = (id: string) => inventory.items.find((item) => item.id === id);
	const definition = (kind: string) => itemDefinition(fieldItems, kind);
	const after = (done: boolean) => {
		if (done) changed();
		return done;
	};
	return {
		name,
		inventory: {
			width: inventory.width,
			height: inventory.height,
			slots,
			items: inventory.items,
			size: (item, rotated) => itemSize(definition(item.kind), rotated),
			grams: (item) => definition(item.kind).grams,
			// A body bears no load: the meter is not shown.
			load: () => {
				const weight = carriedGrams(inventory, fieldItems);
				return { weight, limit: Math.max(1, weight), tier: "normal" };
			},
			fits: (id, to) => canMove(inventory, fieldItems, id, to),
			move: (id, to) => after(moveItem(inventory, fieldItems, id, to)),
			rotate: rotateItem,
			use: () => false,
			slotsFor: (id) => {
				const item = found(id);
				return (item && definition(item.kind).slots) || [];
			},
			cookable: () => false,
			cook: () => false,
			makeable: () => false,
			make: () => false,
			usable: () => false,
			stow: (id) => {
				const item = found(id);
				const at = item && firstFit(inventory, fieldItems, item.kind);
				return after(Boolean(at && moveItem(inventory, fieldItems, id, at)));
			},
			drop: () => false,
			sort: () => after(sortItems(inventory, fieldItems)),
			category: (id) => itemCategory(found(id)?.kind),
			ground: () => [],
			pickUp: () => false,
		},
		take(index, id, to) {
			const { pack, packLimit } = member(index);
			const item = found(id);
			if (
				!item ||
				carriedGrams(pack, fieldItems) + definition(item.kind).grams >
					packLimit()
			)
				return false;
			return after(transferItem(inventory, pack, fieldItems, id, to));
		},
		give: (index, id, to) =>
			after(transferItem(member(index).pack, inventory, fieldItems, id, to)),
	};
}
