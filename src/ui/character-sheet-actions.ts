import {
	itemMenuActions,
	type SheetInventory,
	type SheetItem,
} from "./character-sheet-model";
import type { ItemAction } from "./character-sheet-overlays";

/** The item menu's actions as labelled callbacks: use, cook, make, equip (swapping), take off and drop. */
export function itemActions(
	inventory: SheetInventory,
	hooks: {
		use(id: string): void;
		/** An action changed the inventory: the sheet draws again. */
		done(): void;
		dropped(): void;
		blocked(): void;
	},
) {
	const { done } = hooks;
	return (item: SheetItem): ItemAction[] =>
		itemMenuActions(inventory, item).map((entry) => {
			if (entry.action === "use")
				return ["sheetMenuUse", () => hooks.use(item.id)];
			if (entry.action === "cook")
				return [
					"sheetMenuCook",
					() => {
						if (inventory.cook(item.id)) done();
					},
				];
			if (entry.action === "make")
				return [
					"sheetMenuMake",
					() => {
						if (inventory.make(item.id)) done();
					},
				];
			if (entry.action === "equip")
				return [
					"sheetMenuEquip",
					() => {
						const worn = inventory.items.find(({ at }) => at === entry.slot);
						if (
							(!worn || inventory.stow(worn.id)) &&
							inventory.move(item.id, entry.slot)
						)
							return done();
						if (worn && worn.at !== entry.slot)
							inventory.move(worn.id, entry.slot);
						hooks.blocked();
					},
				];
			if (entry.action === "unequip")
				return [
					"sheetMenuUnequip",
					() => {
						if (inventory.stow(item.id)) done();
						else hooks.blocked();
					},
				];
			return [
				"sheetMenuDrop",
				() => {
					if (!inventory.drop(item.id)) return;
					hooks.dropped();
					done();
				},
			];
		});
}
