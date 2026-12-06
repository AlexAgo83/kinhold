import type { PlainMessage, Translator } from "./catalogs/format-message";
import {
	itemMenuActions,
	type SheetCell,
	type SheetInventory,
	type SheetItem,
	type SheetSlot,
	type SheetTarget,
} from "./character-sheet-model";
import { type ItemAction, sheetOverlays } from "./character-sheet-overlays";
import { slotLabels } from "./character-sheet-profile";
import { element } from "./dom";
import { itemIcon } from "./item-icons";

export const itemLabels: Record<
	string,
	readonly [PlainMessage, PlainMessage, PlainMessage?]
> = {
	sword: ["sheetSword", "sheetSwordDesc", "sheetSwordShort"],
	helmet: ["sheetHelmet", "sheetHelmetDesc"],
	rope: ["sheetRope", "sheetRopeDesc"],
	waterskin: ["sheetWaterskin", "sheetWaterskinDesc"],
	rations: ["sheetRations", "sheetRationsDesc"],
	arrows: ["sheetArrows", "sheetArrowsDesc"],
	herbs: ["sheetHerbs", "sheetHerbsDesc"],
	bandages: ["sheetBandages", "sheetBandagesDesc"],
	notebook: ["sheetNotebook", "sheetNotebookDesc"],
	pack: ["sheetBackpack", "sheetPackDesc"],
	gambeson: ["sheetGambeson", "sheetGambesonDesc"],
	knife: ["sheetKnife", "sheetKnifeDesc"],
	bow: ["sheetBow", "sheetBowDesc"],
	braies: ["sheetBraies", "sheetBraiesDesc"],
	boots: ["sheetBoots", "sheetBootsDesc"],
	shirt: ["sheetShirt", "sheetShirtDesc"],
	cloak: ["sheetCloak", "sheetCloakDesc"],
	hood: ["sheetHood", "sheetHoodDesc"],
	gloves: ["sheetGloves", "sheetGlovesDesc"],
};
const tierLabels = {
	normal: "sheetNormal",
	burdened: "sheetBurdened",
	overloaded: "sheetOverloaded",
} as const;

export function sheetInventory(
	dialog: HTMLElement,
	t: Translator,
	inventory: SheetInventory,
	onUse: () => void,
) {
	const msg = t.formatMessage;
	const number = new Intl.NumberFormat(t.locale, { maximumFractionDigits: 2 });
	const root = element("section", "kf-sheet-inventory");
	const head = element("div", "kf-sheet-backpack-head");
	const load = element("p");
	head.append(element("h2", "", msg("sheetBackpack")), load);
	const grid = element("div", "kf-sheet-grid");
	grid.tabIndex = 0;
	grid.setAttribute("role", "group");
	grid.setAttribute("aria-label", msg("sheetBackpack"));
	grid.title = msg("sheetKeyboardHint");
	grid.style.setProperty("--columns", String(inventory.width));
	grid.style.setProperty("--rows", String(inventory.height));
	const cells = Array.from(
		{ length: inventory.width * inventory.height },
		(_, index) => {
			const cell = element("span", "kf-sheet-cell");
			cell.dataset.x = String(index % inventory.width);
			cell.dataset.y = String(Math.floor(index / inventory.width));
			cell.style.gridArea = `${Number(cell.dataset.y) + 1} / ${Number(cell.dataset.x) + 1}`;
			grid.append(cell);
			return cell;
		},
	);
	const card = element("div", "kf-sheet-item-card");
	const status = element("div", "kf-sheet-status");
	status.setAttribute("role", "status");
	root.append(head, grid, card, status);
	const overlays = sheetOverlays(dialog, msg);
	const slotButtons = new Map<SheetSlot, HTMLButtonElement>();
	const itemButtons = new Map<string, HTMLButtonElement>();
	let selected = inventory.items.find(({ at }) => typeof at !== "string")?.id;
	let keyboardTarget: SheetCell | undefined;
	let drag:
		| {
				id: string;
				pointer: number;
				x: number;
				y: number;
				clientX: number;
				clientY: number;
				rotated: boolean;
				active: boolean;
		  }
		| undefined;

	function slot(key: SheetSlot) {
		const button = element("button", "kf-btn kf-sheet-slot");
		button.type = "button";
		button.dataset.slot = key;
		button.addEventListener("click", () => {
			if (keyboardTarget && selected && inventory.move(selected, key)) {
				keyboardTarget = undefined;
				render();
			} else if (keyboardTarget) {
				status.textContent = msg("sheetBlocked");
			} else if (button.dataset.item) {
				select(button.dataset.item);
			}
		});
		slotButtons.set(key, button);
		return button;
	}

	function labels(item: SheetItem) {
		const labels = itemLabels[item.kind];
		if (!labels)
			throw new RangeError(`Missing labels for inventory item: ${item.kind}`);
		return labels;
	}

	function itemLabel(item: SheetItem, short = false) {
		const [name, , abbreviation] = labels(item);
		return msg(short && abbreviation ? abbreviation : name);
	}

	function setCard(item?: SheetItem) {
		card.replaceChildren();
		card.hidden = item === undefined;
		if (!item) {
			delete card.dataset.item;
			delete card.dataset.size;
			return;
		}
		const rotated = drag?.active
			? drag.rotated
			: (keyboardTarget?.rotated ??
				(typeof item.at === "object" && item.at.rotated));
		const size = inventory.size(item, rotated);
		card.dataset.item = item.id;
		card.dataset.size = `${size.width}x${size.height}`;
		const heading = element("div");
		heading.append(
			element("h3", "", itemLabel(item)),
			element("span", "", msg("sheetSize", size)),
		);
		card.append(
			heading,
			element("p", "", msg(labels(item)[1])),
			element("p", "", msg("sheetInventoryHint")),
		);
	}

	function select(id: string) {
		selected = id;
		keyboardTarget = undefined;
		clearPreview();
		for (const [key, button] of itemButtons)
			button.setAttribute("aria-pressed", String(key === id));
		for (const button of slotButtons.values())
			if (button.dataset.item)
				button.setAttribute("aria-pressed", String(button.dataset.item === id));
		setCard(inventory.items.find((item) => item.id === id));
	}

	function render() {
		overlays.drop();
		for (const button of slotButtons.values()) delete button.dataset.lifted;
		const active = document.activeElement;
		const focusedId =
			active instanceof HTMLElement && active.parentElement === grid
				? active.dataset.item
				: undefined;
		for (const button of itemButtons.values()) button.remove();
		itemButtons.clear();
		for (const [key, button] of slotButtons) {
			const item = inventory.items.find(({ at }) => at === key);
			button.replaceChildren(
				...(item ? itemIcon(item.kind) : []),
				element("span", "", msg(slotLabels[key])),
				element("strong", "", item ? itemLabel(item) : msg("sheetEmptySlot")),
			);
			if (item) {
				button.dataset.item = item.id;
				button.setAttribute("aria-pressed", String(item.id === selected));
			} else {
				delete button.dataset.item;
				button.removeAttribute("aria-pressed");
			}
		}
		for (const item of inventory.items) {
			if (typeof item.at === "string") continue;
			const { x, y, rotated } = item.at;
			const { width, height } = inventory.size(item, rotated);
			const button = element("button", "kf-btn kf-sheet-grid-item");
			button.append(
				...itemIcon(item.kind),
				element("span", "", itemLabel(item, true)),
			);
			button.type = "button";
			button.dataset.item = item.id;
			button.dataset.kind = item.kind;
			button.setAttribute("aria-label", itemLabel(item));
			button.setAttribute("aria-pressed", String(item.id === selected));
			button.title = itemLabel(item);
			button.style.gridArea = `${y + 1} / ${x + 1} / span ${height} / span ${width}`;
			button.addEventListener("click", () => select(item.id));
			itemButtons.set(item.id, button);
			grid.append(button);
		}
		const { weight, limit, tier } = inventory.load();
		load.textContent = msg("sheetLoad", {
			weight: number.format(weight / 1000),
			limit: number.format(limit / 1000),
			tier: msg(tierLabels[tier]),
		});
		clearPreview();
		setCard(inventory.items.find((item) => item.id === selected));
		if (focusedId)
			(
				itemButtons.get(focusedId) ??
				[...slotButtons.values()].find(
					(button) => button.dataset.item === focusedId,
				) ??
				grid
			).focus();
	}

	function clearPreview() {
		for (const cell of cells) delete cell.dataset.target;
		for (const button of slotButtons.values()) delete button.dataset.target;
		status.textContent = "";
	}

	function preview(id: string, to?: SheetTarget) {
		clearPreview();
		if (to === undefined) return;
		const fits = inventory.fits(id, to);
		const mark = fits ? "valid" : "invalid";
		status.textContent = msg(fits ? "sheetFits" : "sheetBlocked");
		if (typeof to === "string") {
			const button = slotButtons.get(to);
			if (button) button.dataset.target = mark;
			return;
		}
		const item = inventory.items.find((item) => item.id === id);
		if (!item) return;
		const size = inventory.size(item, to.rotated);
		for (let y = to.y; y < Math.min(to.y + size.height, inventory.height); y++)
			for (
				let x = to.x;
				x < Math.min(to.x + size.width, inventory.width);
				x++
			) {
				const cell = cells[y * inventory.width + x];
				if (cell) cell.dataset.target = mark;
			}
	}

	function target(
		x: number,
		y: number,
		rotated: boolean,
	): SheetTarget | undefined {
		const hit = document
			.elementFromPoint(x, y)
			?.closest<HTMLElement>("[data-slot]");
		const key = hit?.dataset.slot as SheetSlot | undefined;
		if (key && slotButtons.get(key) === hit) return key;
		const bounds = grid.getBoundingClientRect();
		if (
			x < bounds.left ||
			x >= bounds.right ||
			y < bounds.top ||
			y >= bounds.bottom ||
			!grid.contains(document.elementFromPoint(x, y))
		)
			return;
		return {
			x: Math.floor(((x - bounds.left) * inventory.width) / bounds.width),
			y: Math.floor(((y - bounds.top) * inventory.height) / bounds.height),
			rotated,
		};
	}

	function itemAt(event: Event) {
		return (event.target as Element | null)?.closest<HTMLButtonElement>(
			"[data-item]",
		)?.dataset.item;
	}

	dialog.addEventListener("pointerdown", (event) => {
		const id = itemAt(event);
		const item = inventory.items.find((item) => item.id === id);
		if (event.button !== 0 || drag || !item) return;
		select(item.id);
		drag = {
			id: item.id,
			pointer: event.pointerId,
			x: event.clientX,
			y: event.clientY,
			clientX: event.clientX,
			clientY: event.clientY,
			active: false,
			rotated: typeof item.at === "object" && Boolean(item.at.rotated),
		};
	});
	dialog.addEventListener("pointermove", (event) => {
		if (!drag || drag.pointer !== event.pointerId) return;
		if (!drag.active) {
			if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5)
				return;
			drag.active = true;
			dialog.setPointerCapture(event.pointerId);
			const item = inventory.items.find((entry) => entry.id === drag?.id);
			if (item) overlays.lift(item.kind, itemLabel(item, true));
			source(drag.id)?.setAttribute("data-lifted", "");
		}
		drag.clientX = event.clientX;
		drag.clientY = event.clientY;
		carry();
		preview(drag.id, target(drag.clientX, drag.clientY, drag.rotated));
	});
	/** The item's button in the grid or its equipment slot. */
	function source(id: string) {
		return (
			itemButtons.get(id) ??
			[...slotButtons.values()].find((button) => button.dataset.item === id)
		);
	}
	function carry() {
		const item = inventory.items.find((entry) => entry.id === drag?.id);
		if (!drag || !item) return;
		const cell = grid.getBoundingClientRect().width / inventory.width;
		overlays.carry(
			drag.clientX,
			drag.clientY,
			cell,
			inventory.size(item, drag.rotated),
			drag.rotated,
		);
	}
	dialog.addEventListener("pointerup", (event) => {
		if (!drag || drag.pointer !== event.pointerId) return;
		const current = drag;
		drag = undefined;
		if (!current.active) return;
		const to = target(event.clientX, event.clientY, current.rotated);
		if (to !== undefined) inventory.move(current.id, to);
		render();
	});
	function cancelDrag() {
		if (!drag) return;
		source(drag.id)?.removeAttribute("data-lifted");
		overlays.drop();
		drag = undefined;
		clearPreview();
		setCard(inventory.items.find((item) => item.id === selected));
	}
	dialog.addEventListener("pointercancel", cancelDrag);
	dialog.addEventListener("lostpointercapture", cancelDrag);
	dialog.addEventListener("pointerleave", () => {
		if (!drag?.active) cancelDrag();
	});

	function use(id: string) {
		if (!inventory.use(id)) return;
		onUse();
		selected = inventory.items.some((item) => item.id === id) ? id : undefined;
		render();
	}
	function actions(item: SheetItem): ItemAction[] {
		const done = () => {
			onUse();
			render();
		};
		return itemMenuActions(inventory, item).map((entry) => {
			if (entry.action === "use") return ["sheetMenuUse", () => use(item.id)];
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
						status.textContent = msg("sheetBlocked");
					},
				];
			if (entry.action === "unequip")
				return [
					"sheetMenuUnequip",
					() => {
						if (inventory.stow(item.id)) done();
						else status.textContent = msg("sheetBlocked");
					},
				];
			return [
				"sheetMenuDrop",
				() => {
					if (!inventory.drop(item.id)) return;
					selected = undefined;
					done();
				},
			];
		});
	}
	function menu(id: string, x: number, y: number) {
		const item = inventory.items.find((entry) => entry.id === id);
		if (!item || drag?.active) return;
		select(id);
		overlays.show(id, itemLabel(item), actions(item), x, y, () =>
			(source(id) ?? grid).focus({ preventScroll: true }),
		);
	}
	dialog.addEventListener("contextmenu", (event) => {
		const id = itemAt(event);
		if (!id) return;
		event.preventDefault();
		menu(id, event.clientX, event.clientY);
	});

	const arrows: Record<string, readonly [number, number]> = {
		ArrowUp: [0, -1],
		ArrowDown: [0, 1],
		ArrowLeft: [-1, 0],
		ArrowRight: [1, 0],
	};
	dialog.addEventListener("keydown", (event) => {
		if (event.code === "KeyR" && drag?.active) {
			drag.rotated =
				inventory.rotate({ x: 0, y: 0, rotated: drag.rotated }).rotated ===
				true;
			const item = inventory.items.find((item) => item.id === drag?.id);
			setCard(item);
			carry();
			preview(drag.id, target(drag.clientX, drag.clientY, drag.rotated));
			event.preventDefault();
			return;
		}
		const focused = itemAt(event);
		if (
			focused &&
			(event.key === "ContextMenu" || (event.shiftKey && event.key === "F10"))
		) {
			event.preventDefault();
			const box = (event.target as Element).getBoundingClientRect();
			menu(focused, box.left + box.width / 2, box.top + box.height / 2);
			return;
		}
		if (event.code === "KeyU" && focused) {
			event.preventDefault();
			use(focused);
			return;
		}
		if (
			event.target !== grid &&
			(!focused || (!arrows[event.key] && event.code !== "KeyR"))
		)
			return;
		const item = inventory.items.find(
			(item) => item.id === (focused ?? selected),
		);
		if (!item) return;
		const direction = arrows[event.key];
		if (!direction && event.code !== "KeyR" && event.key !== "Enter") return;
		event.preventDefault();
		if (selected !== item.id) select(item.id);
		const from =
			keyboardTarget ??
			(typeof item.at === "object" ? item.at : { x: 0, y: 0 });
		if (event.key === "Enter") {
			if (inventory.move(item.id, from)) {
				keyboardTarget = undefined;
				render();
			}
			return;
		}
		keyboardTarget = direction
			? {
					x: Math.max(0, Math.min(inventory.width - 1, from.x + direction[0])),
					y: Math.max(0, Math.min(inventory.height - 1, from.y + direction[1])),
					rotated: from.rotated,
				}
			: inventory.rotate(from);
		grid.focus();
		preview(item.id, keyboardTarget);
		setCard(item);
	});
	return { root, slot, render };
}
