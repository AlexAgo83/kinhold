import type { PlainMessage, Translator } from "./catalogs/format-message";
import type {
	SheetCategory,
	SheetInventory,
	SheetItem,
} from "./character-sheet-model";
import { element } from "./dom";
import { itemLabels } from "./item-labels";

const views = ["backpack", "belt", "nearby"] as const;
type PackView = (typeof views)[number];
const filters = [
	["all", "sheetFilterAll"],
	["weapons", "sheetFilterWeapons"],
	["wear", "sheetFilterWear"],
	["food", "sheetFilterFood"],
	["tools", "sheetFilterTools"],
] as const satisfies readonly (readonly [
	SheetCategory | "all",
	PlainMessage,
])[];

/** The backpack's tabs (Backpack, Belt, Nearby), its search, category chips and sort button, and the items they let through. */
export function packBar(
	t: Translator,
	inventory: SheetInventory,
	/** The view, filter or order changed: the backpack draws again. */
	changed: () => void,
) {
	const msg = t.formatMessage;
	let view: PackView = "backpack";
	let filter: SheetCategory | "all" = "all";
	let query = "";
	const fold = (text: string) => text.toLocaleLowerCase(t.locale);

	const tabs = element("div", "kf-sheet-pack-tabs");
	tabs.setAttribute("role", "tablist");
	tabs.setAttribute("aria-label", msg("sheetPackTabs"));
	const tabButtons = views.map((key) => {
		const tab = element("button", "kf-sheet-pack-tab");
		tab.type = "button";
		tab.dataset.view = key;
		tab.setAttribute("role", "tab");
		tab.addEventListener("click", () => {
			view = key;
			changed();
		});
		tabs.append(tab);
		return tab;
	});

	const search = element("input", "kf-sheet-search");
	search.type = "search";
	search.placeholder = msg("sheetSearch");
	search.setAttribute("aria-label", msg("sheetSearch"));
	search.addEventListener("input", () => {
		query = fold(search.value.trim());
		changed();
	});
	const chips = element("div", "kf-sheet-filters");
	chips.setAttribute("role", "group");
	chips.setAttribute("aria-label", msg("sheetFilters"));
	const chipButtons = filters.map(([key, label]) => {
		const chip = element("button", "kf-sheet-filter", msg(label));
		chip.type = "button";
		chip.addEventListener("click", () => {
			filter = key;
			changed();
		});
		chips.append(chip);
		return chip;
	});
	const sort = element("button", "kf-btn kf-sheet-sort", msg("sheetSortMark"));
	sort.type = "button";
	sort.setAttribute("aria-label", msg("sheetSort"));
	sort.title = msg("sheetSort");
	sort.addEventListener("click", () => {
		if (inventory.sort()) changed();
	});
	const tools = element("div", "kf-sheet-tools");
	tools.append(search, chips, sort);

	return {
		tabs,
		tools,
		get view() {
			return view;
		},
		/** Labels and pressed states, read again on every draw: the ground changes while the sheet is open. */
		update() {
			const labels = {
				backpack: msg("sheetBackpack"),
				belt: msg("sheetSlotBelt"),
				nearby: msg("sheetNearby", { count: inventory.ground().length }),
			};
			for (const [index, key] of views.entries()) {
				const tab = tabButtons[index];
				if (!tab) continue;
				tab.textContent = labels[key];
				tab.setAttribute("aria-selected", String(key === view));
			}
			for (const [index, [key]] of filters.entries())
				chipButtons[index]?.setAttribute(
					"aria-pressed",
					String(key === filter),
				);
		},
		/** Whether the item passes the search and the category chip. */
		matches(item: SheetItem) {
			const name = itemLabels[item.kind]?.[0];
			return (
				(filter === "all" || inventory.category(item.id) === filter) &&
				(!query || (name !== undefined && fold(msg(name)).includes(query)))
			);
		},
	};
}
