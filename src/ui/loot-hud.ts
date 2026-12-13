import type { PlainMessage, Translator } from "./catalogs/format-message";
import { cssSize, element } from "./dom";
import { itemLabels } from "./item-labels";
import "./loot-hud.css";
import { lootPanel } from "./loot-panel";
import { revealKey, withinRange } from "./loot-reveal";
import { lootSelection } from "./loot-selection";
import { objectCard } from "./object-card";
import { hudPanel } from "./region-hud-panels";

export type LootAction =
	| "open"
	| "search"
	| "carry"
	| "examine"
	| "take"
	| "skin";
export type LootKind = "chest" | "bag" | "item" | "bush" | "herbs" | "carcass";
export type LootMarker = {
	id: string;
	kind: LootKind;
	item?: string;
	x: number;
	y: number;
	visible: boolean;
	/** Metres from the camera; markers beyond `markerRange` stay hidden. */
	distance?: number;
	near: boolean;
	/** How many items it holds, and whether a picked plant is growing back: the card's state line. */
	count?: number;
	regrowing?: boolean;
	/** A deer's body not yet skinned. */
	skin?: boolean;
};

const menus: Record<LootKind, readonly [LootAction, PlainMessage][]> = {
	chest: [
		["open", "hudOpen"],
		["search", "hudSearch"],
		["carry", "hudCarry"],
		["examine", "hudExamine"],
	],
	bag: [
		["search", "hudSearch"],
		["examine", "hudExamine"],
	],
	carcass: [
		["search", "hudLoot"],
		["examine", "hudExamine"],
	],
	item: [
		["take", "lootTake"],
		["examine", "hudExamine"],
	],
	bush: [
		["take", "lootPick"],
		["examine", "hudExamine"],
	],
	herbs: [
		["take", "lootPick"],
		["examine", "hudExamine"],
	],
};
const skinMenu: readonly [LootAction, PlainMessage][] = [
	["skin", "lootSkin"],
	["examine", "hudExamine"],
];
const menuOf = (marker: Pick<LootMarker, "kind" | "skin">) =>
	marker.skin ? skinMenu : menus[marker.kind];

/**
 * World markers, the selected object's card, the right-click menu and the two-grid panel for chests,
 * bags and loose items. A marker shows only over the selected object, or over all of them while Alt is held.
 */
export function lootHud(
	root: HTMLElement,
	canvas: HTMLCanvasElement,
	translator: Translator,
	interact: (id: string, action: LootAction) => void,
	/** The object's model as a still picture, drawn by the app; absent where there is no model. */
	picture: (marker: LootMarker) => Promise<string | undefined> | undefined,
	/** Tells the HUD whether the object card takes the member card's place. */
	selected: (shown: boolean) => void,
) {
	const { formatMessage: msg } = translator;
	const label = (kind: string) => {
		const labels = itemLabels[kind];
		if (!labels) throw new RangeError(`Missing labels for item: ${kind}`);
		return msg(labels[0]);
	};
	const name = (
		marker: Pick<LootMarker, "kind" | "item" | "count" | "skin">,
	) =>
		marker.skin
			? msg("lootDeer")
			: marker.kind === "chest"
				? msg("hudChest")
				: marker.kind === "bag"
					? msg("lootBag")
					: marker.kind === "bush"
						? msg("lootBush")
						: marker.kind === "herbs"
							? msg("lootHerbs")
							: marker.kind === "carcass"
								? msg(marker.count === 0 ? "lootCarcassEmpty" : "lootCarcass")
								: label(marker.item ?? "");

	const markers = new Map<string, HTMLButtonElement>();
	let known: readonly LootMarker[] = [];
	const card = objectCard(translator);
	const pictures = new Map<string, string | undefined>();
	const selection = lootSelection((id) => {
		showCard();
		selected(id !== undefined);
	});
	/** Every marker shows while Alt is held, or after two quick presses until a single one; the key never reaches the browser's menu bar. */
	const reveal = revealKey();
	window.addEventListener("keydown", (event) => {
		if (event.key !== "Alt") return;
		event.preventDefault();
		if (!event.repeat) reveal.press();
	});
	window.addEventListener("keyup", (event) => {
		if (event.key !== "Alt") return;
		event.preventDefault();
		reveal.release();
	});
	window.addEventListener("blur", () => {
		reveal.reset();
	});
	function summary(marker: LootMarker) {
		if (marker.skin) return msg("objectToSkin");
		if (marker.kind === "bush" || marker.kind === "herbs")
			return msg(marker.regrowing ? "objectRegrowing" : "objectRipe");
		const count = marker.count ?? 0;
		if (marker.kind === "item" && count < 2) return msg("objectOnGround");
		return count === 0
			? msg("objectEmpty")
			: count === 1
				? msg("objectOneItem")
				: msg("objectItems", { count: String(count) });
	}
	function showCard() {
		const marker = known.find(({ id }) => id === selection.id);
		if (!marker) return card.update(undefined);
		const key = `${marker.kind}:${marker.item ?? ""}`;
		if (!pictures.has(key)) {
			pictures.set(key, undefined);
			void picture(marker)?.then((url) => {
				pictures.set(key, url);
				showCard();
			});
		}
		card.update({
			id: marker.id,
			name: name(marker),
			summary: summary(marker),
			actions: menuOf(marker).map(([action, text]) => [
				msg(text),
				() => interact(marker.id, action),
			]),
			icon: () => lootIcon(marker.kind),
			picture: pictures.get(key),
		});
	}

	const context = hudPanel("kf-hud-context", "top");
	context.hidden = true;
	const heading = element("h2");
	context.append(heading);
	root.append(context);
	function closeContext(focus = true) {
		if (context.hidden) return false;
		context.hidden = true;
		if (focus) canvas.focus({ preventScroll: true });
		return true;
	}
	root.addEventListener(
		"pointerdown",
		(event) => {
			if (event.target instanceof Node && !context.contains(event.target))
				closeContext(false);
		},
		true,
	);
	function showContext(id: string, point: { x: number; y: number }) {
		const marker = known.find((entry) => entry.id === id);
		if (!marker) return;
		showMenu(
			name(marker),
			menuOf(marker).map(([action, key]) => [
				msg(key),
				() => interact(id, action),
			]),
			point,
		);
	}
	/** A menu of named actions at a screen point; the first one is the default. */
	function showMenu(
		title: string,
		entries: readonly (readonly [string, () => void])[],
		point: { x: number; y: number },
	) {
		heading.textContent = title;
		context.setAttribute("aria-label", title);
		const rows = entries.map(([text, run], index) => {
			const control = element("button", "kf-btn kf-base-btn kf-hud-row");
			control.type = "button";
			control.append(text);
			control.style.setProperty("--row-delay", `${index * 60}ms`);
			if (index === 0)
				control.append(element("small", "", msg("hudDefaultAction")));
			control.addEventListener("click", () => {
				closeContext();
				run();
			});
			return control;
		});
		context.replaceChildren(heading, ...rows);
		context.hidden = false;
		const scale = Number(getComputedStyle(context).zoom) || 1;
		const maxX = innerWidth / scale - context.offsetWidth;
		const maxY = innerHeight / scale - context.offsetHeight;
		context.style.left = `${Math.max(0, Math.min(point.x / scale, maxX))}px`;
		context.style.top = `${Math.max(0, Math.min(point.y / scale, maxY))}px`;
		rows[0]?.focus({ preventScroll: true });
	}

	function update(list: readonly LootMarker[]) {
		known = list;
		selection.keep(list);
		showCard();
		// Read once per update, not per marker: a style or size read per marker and per frame forced the browser to
		// recompute the page's styles for every loot marker (M-2213).
		const listed = new Set(list.map((entry) => entry.id));
		const { width, height } = cssSize(canvas);
		let zoom: number | undefined;
		for (const [id, button] of markers)
			if (!listed.has(id)) {
				button.remove();
				markers.delete(id);
			}
		for (const marker of list) {
			let button = markers.get(marker.id);
			if (!button) {
				const created = element("button", "kf-loot-marker");
				created.type = "button";
				created.dataset.loot = marker.id;
				created.dataset.kind = marker.kind;
				created.append(lootIcon(marker.kind));
				created.addEventListener("click", () => {
					const box = created.getBoundingClientRect();
					showContext(marker.id, { x: box.right, y: box.top });
				});
				// Right above the scene, so menus and the loot panel cover the markers.
				canvas.after(created);
				markers.set(marker.id, created);
				button = created;
			}
			const text = name(marker);
			if (button.title !== text) {
				button.setAttribute("aria-label", text);
				button.title = text;
			}
			button.hidden =
				!(reveal.active || marker.id === selection.id) ||
				!marker.visible ||
				!withinRange(marker.distance) ||
				marker.x < 0 ||
				marker.y < 0 ||
				marker.x >= width ||
				marker.y >= height;
			button.dataset.near = String(marker.near);
			// A body searched to the last item stays marked as emptied.
			button.dataset.empty = String(marker.count === 0);
			// A hidden marker is placed when it shows again.
			if (button.hidden) continue;
			// The marker is zoomed by the interface scale, and CSS zoom scales left/top too. Every marker shares it.
			zoom ??= Number(getComputedStyle(button).zoom) || 1;
			button.style.left = `${marker.x / zoom}px`;
			button.style.top = `${marker.y / zoom}px`;
		}
	}

	const panel = lootPanel(root, canvas, msg, label);
	return {
		update,
		card: card.root,
		/** Selects an object (its card and marker show), or clears the selection. */
		select: selection.select,
		get selected() {
			return selection.id;
		},
		name: (id: string) => {
			const marker = known.find((entry) => entry.id === id);
			return marker ? name(marker) : "";
		},
		showContext,
		showMenu,
		/** The first action of the menu, the one a plain right click runs. */
		runDefault(id: string) {
			const marker = known.find((entry) => entry.id === id);
			const action = marker && menuOf(marker)[0]?.[0];
			if (action) interact(id, action);
		},
		panel,
		close() {
			return closeContext() || panel.close();
		},
	};
}

function lootIcon(kind: LootKind) {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("viewBox", "0 0 20 20");
	svg.setAttribute("aria-hidden", "true");
	const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
	path.setAttribute(
		"d",
		kind === "chest"
			? "M4 8h12v8H4zM3 5h14v3H3zM10 5v11"
			: kind === "bag"
				? "M6 17c-2-6 0-10 4-10s6 4 4 10zM8 7c0-2 4-2 4 0"
				: kind === "bush"
					? "M4 15c-2-5 2-9 6-9s8 4 6 9zM10 15v3M8 10h.01M12 12h.01"
					: kind === "herbs"
						? "M10 17V8M10 12c-3 0-5-2-5-5 3 0 5 2 5 5zm0-2c0-3 2-5 5-5 0 3-2 5-5 5zM6 17h8"
						: kind === "carcass"
							? "M3 13c0-3 3-5 7-5s7 2 7 5zM5 13l-1 4M9 13l-1 4M13 13l1 4M16 9l2-2M4 9 2 8"
							: "M5 15 14 6m-2-1 3 3M4 16l2-2",
	);
	svg.append(path);
	return svg;
}
