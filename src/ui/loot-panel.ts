import type { Translator } from "./catalogs/format-message";
import type { SheetCell } from "./character-sheet-model";
import { element } from "./dom";
import { itemTile } from "./item-tile";

type Side = "box" | "pack";
type GridItem = { id: string; kind: string; at: SheetCell | string };
type Load = {
	load?(): string;
	/** The weight carried over the weight allowed, and how heavy that feels: drawn as a bar. */
	fill?(): { ratio: number; tier: "normal" | "burdened" | "overloaded" };
};
type LootGrid = {
	width: number;
	height: number;
	items: readonly GridItem[];
	size(item: GridItem, rotated?: boolean): { width: number; height: number };
};
/** The two-grid panel of a chest, a bag or a trade: drag or click items across. */
export function lootPanel(
	root: HTMLElement,
	canvas: HTMLCanvasElement,
	msg: Translator["formatMessage"],
	label: (kind: string) => string,
) {
	const section = element("section", "kf-loot kf-paper");
	section.hidden = true;
	section.tabIndex = -1;
	const title = element("h2");
	title.id = "kf-loot-title";
	section.setAttribute("aria-labelledby", title.id);
	const close = element("button", "kf-btn kf-loot__close", msg("sheetCross"));
	close.type = "button";
	close.setAttribute("aria-label", msg("baseClose"));
	const head = element("header", "kf-loot__head");
	head.append(title, close);
	const tabs = element("div", "kf-loot__tabs");
	tabs.setAttribute("role", "tablist");
	const body = element("div", "kf-loot__body");
	const hint = element("p", "kf-loot__hint", msg("lootHint"));
	section.append(head, tabs, body, hint);
	root.append(section);

	let spec:
		| {
				title: string;
				/** The name over the first grid, when it is not the window title. */
				owner?: string;
				/** The name over the second grid, when it is not "Mon sac". */
				mine?: string;
				/** Replaces the usual hint; `reach` sits at its right. */
				hint?: string;
				reach?: string;
				box: LootGrid & Load;
				pack: LootGrid & { load(): string } & Omit<Load, "load">;
				place(id: string, to: Side, at?: SheetCell): boolean;
				/** Absent when the other grid is not to be emptied, as in a trade. */
				takeAll?(): void;
		  }
		| undefined;
	let shown: Side = "box";
	const grids = new Map<Side, HTMLElement>();
	let drag:
		| {
				id: string;
				from: Side;
				button: HTMLElement;
				startX: number;
				startY: number;
				rotated: boolean;
				moved: boolean;
		  }
		| undefined;

	close.addEventListener("click", () => hide());
	section.addEventListener("keydown", (event) => {
		if ((event.key === "e" || event.key === "E") && spec?.takeAll) {
			event.preventDefault();
			spec.takeAll();
			render();
		}
		if ((event.key === "r" || event.key === "R") && drag) {
			event.preventDefault();
			drag.rotated = !drag.rotated;
			drag.button.dataset.rotated = String(drag.rotated);
		}
	});

	function cellAt(side: Side, clientX: number, clientY: number) {
		const grid = grids.get(side);
		const inventory = side === "box" ? spec?.box : spec?.pack;
		if (!grid || !inventory || grid.offsetParent === null) return undefined;
		const box = grid.getBoundingClientRect();
		const x = Math.floor(((clientX - box.left) / box.width) * inventory.width);
		const y = Math.floor(((clientY - box.top) / box.height) * inventory.height);
		if (x < 0 || y < 0 || x >= inventory.width || y >= inventory.height)
			return undefined;
		return { x, y };
	}

	function grid(side: Side, inventory: LootGrid, heading: string) {
		const wrap = element("div", "kf-loot__side");
		wrap.dataset.side = side;
		const top = element("div", "kf-loot__side-head");
		top.append(element("h3", "", heading));
		const own = side === "pack" ? spec?.pack : spec?.box;
		const load = own?.load?.();
		if (load) top.append(element("span", "", load));
		const fill = own?.fill?.();
		let gauge: HTMLElement | undefined;
		if (fill) {
			gauge = element("div", "kf-loot__gauge");
			gauge.dataset.tier = fill.tier;
			const bar = element("i");
			bar.style.width = `${Math.min(100, Math.round(fill.ratio * 100))}%`;
			gauge.append(bar);
		}
		const cells = element("div", "kf-sheet-grid kf-loot__grid");
		cells.setAttribute("role", "group");
		cells.setAttribute("aria-label", heading);
		cells.style.setProperty("--columns", String(inventory.width));
		cells.style.setProperty("--rows", String(inventory.height));
		for (let index = 0; index < inventory.width * inventory.height; index++) {
			const cell = element("span", "kf-sheet-cell");
			cell.style.gridArea = `${Math.floor(index / inventory.width) + 1} / ${(index % inventory.width) + 1}`;
			cells.append(cell);
		}
		for (const item of inventory.items) {
			if (typeof item.at === "string") continue;
			const { x, y, rotated } = item.at;
			const { width, height } = inventory.size(item, rotated);
			const button = itemTile(
				element("button", "kf-btn kf-sheet-grid-item"),
				item.kind,
				label(item.kind),
			);
			button.type = "button";
			button.dataset.item = item.id;
			button.style.gridArea = `${y + 1} / ${x + 1} / span ${height} / span ${width}`;
			button.addEventListener("pointerdown", (event) => {
				if (event.button !== 0) return;
				button.setPointerCapture(event.pointerId);
				drag = {
					id: item.id,
					from: side,
					button,
					startX: event.clientX,
					startY: event.clientY,
					rotated: Boolean(rotated),
					moved: false,
				};
			});
			button.addEventListener("pointermove", (event) => {
				if (drag?.button !== button) return;
				const dx = event.clientX - drag.startX;
				const dy = event.clientY - drag.startY;
				if (!drag.moved && Math.hypot(dx, dy) < 5) return;
				drag.moved = true;
				button.classList.add("is-dragging");
				button.style.translate = `${dx}px ${dy}px`;
			});
			button.addEventListener("pointerup", (event) => {
				if (drag?.button !== button || !spec) return;
				const { id, from, moved } = drag;
				drag = undefined;
				if (!moved) {
					// A plain click or tap sends the item across to the other grid.
					spec.place(id, from === "box" ? "pack" : "box");
				} else {
					for (const to of ["box", "pack"] as const) {
						const cell = cellAt(to, event.clientX, event.clientY);
						if (cell) {
							spec.place(id, to, {
								...cell,
								rotated: button.dataset.rotated === "true",
							});
							break;
						}
					}
				}
				render();
			});
			button.addEventListener("pointercancel", () => {
				drag = undefined;
				render();
			});
			button.addEventListener("keydown", (event) => {
				if (event.key !== "Enter") return;
				event.preventDefault();
				spec?.place(item.id, side === "box" ? "pack" : "box");
				render();
			});
			cells.append(button);
		}
		grids.set(side, cells);
		wrap.append(top, ...(gauge ? [gauge] : []), cells);
		return wrap;
	}

	function render() {
		if (!spec) return;
		const focused = document.activeElement;
		const refocus = focused instanceof HTMLElement && section.contains(focused);
		title.textContent = spec.title;
		const takeAll = element("button", "kf-btn kf-btn--primary kf-loot__take");
		takeAll.type = "button";
		takeAll.append(
			msg("lootTakeAll"),
			element("kbd", "kf-key", msg("lootTakeKey")),
		);
		takeAll.setAttribute("aria-keyshortcuts", "E");
		takeAll.disabled = !spec.box.items.length;
		takeAll.addEventListener("click", () => {
			spec?.takeAll?.();
			render();
		});
		const box = grid("box", spec.box, spec.owner ?? spec.title);
		if (spec.takeAll) box.append(takeAll);
		const pack = grid("pack", spec.pack, spec.mine ?? msg("lootMine"));
		section.dataset.shown = shown;
		section.dataset.mode = spec.takeAll ? "loot" : "trade";
		hint.replaceChildren(spec.hint ?? msg("lootHint"));
		if (spec.reach) hint.append(element("span", "", spec.reach));
		close.replaceChildren(
			...(spec.takeAll
				? [msg("sheetCross")]
				: [msg("tradeClose"), element("kbd", "kf-key", msg("tradeCloseKey"))]),
		);
		body.replaceChildren(box, pack);
		tabs.replaceChildren(
			...(
				[
					["box", spec.owner ?? spec.title],
					["pack", spec.mine ?? msg("lootMine")],
				] as const
			).map(([side, text]) => {
				const tab = element("button", "kf-btn kf-loot__tab", text);
				tab.type = "button";
				tab.setAttribute("role", "tab");
				tab.setAttribute("aria-selected", String(shown === side));
				tab.addEventListener("click", () => {
					shown = side;
					render();
				});
				return tab;
			}),
		);
		if (refocus && !section.contains(document.activeElement)) section.focus();
	}

	function hide() {
		if (section.hidden) return false;
		section.hidden = true;
		spec = undefined;
		canvas.focus({ preventScroll: true });
		return true;
	}

	return {
		show(next: NonNullable<typeof spec>) {
			spec = next;
			shown = "box";
			section.hidden = false;
			render();
			section.focus({ preventScroll: true });
		},
		render,
		close: hide,
		get open() {
			return !section.hidden;
		},
	};
}
