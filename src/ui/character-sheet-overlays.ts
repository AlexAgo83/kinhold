import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { itemIcon } from "./item-icons";
import "./character-sheet-overlays.css";

export type ItemAction = readonly [PlainMessage, () => void];

/** The item actions menu and the tile carried under the pointer during a drag. */
export function sheetOverlays(
	pane: HTMLElement,
	msg: Translator["formatMessage"],
) {
	const menu = element("div", "kf-sheet-menu kf-paper");
	menu.setAttribute("role", "menu");
	menu.hidden = true;
	const tile = element("div", "kf-btn kf-sheet-grid-item kf-sheet-tile");
	tile.setAttribute("aria-hidden", "true");
	tile.hidden = true;
	// Kept out of the pane's column grid: they go to the dialog itself on first use.
	const attach = () => {
		if (!menu.isConnected) (pane.closest("dialog") ?? pane).append(menu, tile);
	};
	let owner: string | undefined;
	let restore: (() => void) | undefined;

	// The sheet is zoomed with the interface scale: fixed positions are in its units.
	const scale = () =>
		Number(getComputedStyle(pane.closest(".kf-sheet") ?? pane).zoom) || 1;

	function close(focus = true) {
		if (menu.hidden) return;
		menu.hidden = true;
		owner = undefined;
		if (focus) restore?.();
		restore = undefined;
	}

	function items() {
		return [...menu.querySelectorAll<HTMLButtonElement>("[role=menuitem]")];
	}

	menu.addEventListener("keydown", (event) => {
		const list = items();
		const index = list.indexOf(document.activeElement as HTMLButtonElement);
		const step =
			event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
		if (step) list[(index + step + list.length) % list.length]?.focus();
		else if (event.key === "Home") list[0]?.focus();
		else if (event.key === "End") list.at(-1)?.focus();
		else if (event.key === "Escape") close();
		else if (event.key === "Tab") close(false);
		else return;
		// Escape must not also close the sheet, nor the arrows move the camera.
		if (event.key !== "Tab") event.preventDefault();
		event.stopPropagation();
	});
	(pane.closest("dialog") ?? pane).addEventListener(
		"pointerdown",
		(event) => {
			if (event.target instanceof Node && !menu.contains(event.target))
				close(false);
		},
		true,
	);

	return {
		/** Opens the menu for an item at a viewport point; a second request for the same item keeps it. */
		show(
			id: string,
			label: string,
			actions: readonly ItemAction[],
			x: number,
			y: number,
			onClose: () => void,
		) {
			if (owner === id && !menu.hidden) return;
			attach();
			owner = id;
			restore = onClose;
			menu.setAttribute("aria-label", msg("sheetMenuLabel", { item: label }));
			menu.replaceChildren(
				...actions.map(([text, act]) => {
					const row = element(
						"button",
						"kf-btn kf-sheet-menu__item",
						msg(text),
					);
					row.type = "button";
					row.setAttribute("role", "menuitem");
					row.addEventListener("click", () => {
						close(false);
						act();
						onClose();
					});
					return row;
				}),
			);
			menu.hidden = false;
			const zoom = scale();
			const maxX = innerWidth / zoom - menu.offsetWidth;
			const maxY = innerHeight / zoom - menu.offsetHeight;
			menu.style.left = `${Math.max(0, Math.min(x / zoom, maxX))}px`;
			menu.style.top = `${Math.max(0, Math.min(y / zoom, maxY))}px`;
			items()[0]?.focus({ preventScroll: true });
		},
		close,
		get open() {
			return !menu.hidden;
		},
		/** Shows the item's tile at its grid size, the pointer on its first cell. */
		lift(kind: string, label: string) {
			attach();
			tile.dataset.kind = kind;
			tile.replaceChildren(...itemIcon(kind), element("span", "", label));
			tile.hidden = false;
		},
		carry(
			x: number,
			y: number,
			cell: number,
			size: { width: number; height: number },
			rotated: boolean,
		) {
			const zoom = scale();
			tile.dataset.rotated = String(rotated);
			tile.style.width = `${(cell * size.width) / zoom}px`;
			tile.style.height = `${(cell * size.height) / zoom}px`;
			tile.style.left = `${(x - cell / 2) / zoom}px`;
			tile.style.top = `${(y - cell / 2) / zoom}px`;
		},
		drop() {
			tile.hidden = true;
		},
	};
}
