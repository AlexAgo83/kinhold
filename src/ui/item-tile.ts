import { itemIcon } from "./item-icons";
import "./item-grid.css";

/** An item tile in a grid: its picture at the tile's size, named for assistive tech and on hover. */
export function itemTile<T extends HTMLElement>(
	button: T,
	kind: string,
	label: string,
): T {
	button.classList.add("kf-item-tile");
	button.dataset.kind = kind;
	button.replaceChildren(...itemIcon(kind));
	button.setAttribute("aria-label", label);
	button.title = label;
	return button;
}
