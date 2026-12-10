import type { PlainMessage, Translator } from "./catalogs/format-message";
import type { ItemAction } from "./character-sheet-overlays";
import { element } from "./dom";
import { itemIcon } from "./item-icons";

/** The selected item's card: its picture, name, size and weight, description and how to act on it. */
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
	const text = element("div", "kf-sheet-card-text");
	text.append(heading, element("p", "", item.description));
	// The actions live in the right-click menu; the card only says how to reach them.
	card.append(
		picture,
		text,
		keyHints(msg, [
			["sheetKeyDoubleClick", "sheetKeyEquip"],
			["sheetKeyRightClick", "sheetKeyActions"],
			["sheetKeyR", "sheetKeyRotate"],
		]),
	);
}

/** Shortcut hints: each key in a keycap, then what it does. */
export function keyHints(
	msg: Translator["formatMessage"],
	hints: readonly (readonly [PlainMessage, PlainMessage])[],
	className = "kf-sheet-card-keys",
) {
	const list = element("div", className);
	for (const [key, effect] of hints) {
		const row = element("span");
		row.append(element("kbd", "", msg(key)), element("span", "", msg(effect)));
		list.append(row);
	}
	return list;
}
