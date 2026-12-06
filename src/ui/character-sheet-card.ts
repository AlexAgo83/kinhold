import type { Translator } from "./catalogs/format-message";
import type { ItemAction } from "./character-sheet-overlays";
import { element } from "./dom";
import { itemIcon } from "./item-icons";

/** The selected item's card: its picture, name, size and weight, description and actions. */
export function itemCard(
	card: HTMLElement,
	msg: Translator["formatMessage"],
	item: {
		id: string;
		kind: string;
		name: string;
		description: string;
		size: { width: number; height: number };
		weight: string;
		actions: readonly ItemAction[];
	},
) {
	card.dataset.item = item.id;
	card.dataset.size = `${item.size.width}x${item.size.height}`;
	const picture = element("div", "kf-sheet-card-icon");
	picture.append(...itemIcon(item.kind));
	const heading = element("div");
	heading.append(
		element("h3", "", item.name),
		element(
			"span",
			"",
			msg("sheetCardSize", { ...item.size, weight: item.weight }),
		),
	);
	const buttons = element("div", "kf-sheet-card-actions");
	buttons.append(
		...item.actions.map(([label, act], index) => {
			const button = element(
				"button",
				index ? "kf-btn" : "kf-btn kf-btn--primary",
				msg(label),
			);
			button.type = "button";
			button.addEventListener("click", act);
			return button;
		}),
		element("p", "", msg("sheetInventoryHint")),
	);
	const text = element("div", "kf-sheet-card-text");
	text.append(heading, element("p", "", item.description), buttons);
	card.append(picture, text);
}
