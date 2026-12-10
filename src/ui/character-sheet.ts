import type { PlainMessage, Translator } from "./catalogs/format-message";
import { origins, trades } from "./character-identity";
import { keyHints } from "./character-sheet-card";
import { sheetInventory } from "./character-sheet-inventory";
import type { SheetLoot, SheetMember } from "./character-sheet-model";
import {
	sheetEquipment,
	sheetSkills,
	sheetWounds,
} from "./character-sheet-profile";
import { type StageRenderer, sheetStage } from "./character-sheet-stage";
import { element } from "./dom";
import "./character-sheet.css";
import "./character-sheet-equipment.css";
import "./character-sheet-backpack.css";

const pages = [
	["equipment", "sheetTabEquipment"],
	["skills", "sheetTabSkills"],
	["wounds", "sheetTabWounds"],
] as const satisfies readonly (readonly [string, PlainMessage])[];
type Page = (typeof pages)[number][0];

export function openCharacterSheet(
	t: Translator,
	squad: readonly SheetMember[],
	onClose: () => void,
	renderer?: StageRenderer,
	/** The member whose tab opens first: the one the player controls. */
	start = 0,
	/** A body being searched, shown in place of the member's equipment, beside their backpack. */
	loot?: SheetLoot,
) {
	const msg = t.formatMessage;
	const dialog = element("dialog", "kf-sheet kf-paper");
	dialog.setAttribute("aria-label", msg("sheetTitle"));
	const header = element("header", "kf-sheet-header");
	const identity = element("div", "kf-sheet-identity");
	const name = element("h1");
	const details = element("p");
	identity.append(name, details);
	const tabs = element("div", "kf-sheet-tabs");
	tabs.setAttribute("role", "tablist");
	tabs.setAttribute("aria-label", msg("sheetTitle"));
	const close = element("button", "kf-btn kf-sheet-close", msg("sheetCross"));
	close.type = "button";
	close.autofocus = true;
	close.setAttribute("aria-label", msg("sheetClose"));
	close.title = msg("sheetClose");
	close.addEventListener("click", () => dialog.close());
	header.append(identity, tabs, close);
	const columns = element("div", "kf-sheet-columns");
	const footer = keyHints(
		msg,
		[
			...(squad.length > 1 ? ([["sheetKeyTab", "sheetKeyNext"]] as const) : []),
			["sheetKeyShift", "sheetKeyGround"],
			["sheetKeyI", "sheetKeyClose"],
		],
		"kf-sheet-footer",
	);
	dialog.append(header, columns, footer);

	let page: Page = "equipment";
	const tabButtons = pages.map(([key, label]) => {
		const tab = element("button", "kf-btn kf-sheet-tab", msg(label));
		tab.type = "button";
		tab.id = `kf-sheet-tab-${key}`;
		tab.setAttribute("role", "tab");
		tab.addEventListener("click", () => turn(key));
		tabs.append(tab);
		return tab;
	});
	tabs.addEventListener("keydown", (event) => {
		const index = pages.findIndex(([key]) => key === page);
		const next =
			event.key === "ArrowRight"
				? index + 1
				: event.key === "ArrowLeft"
					? index - 1
					: event.key === "Home"
						? 0
						: event.key === "End"
							? pages.length - 1
							: undefined;
		if (next === undefined) return;
		event.preventDefault();
		const [key] = pages[(next + pages.length) % pages.length] ?? pages[0];
		turn(key);
		tabButtons[pages.findIndex(([entry]) => entry === key)]?.focus();
	});

	let active = Math.max(0, Math.min(start, squad.length - 1));
	const panes = squad.map((member, index) => {
		const pane = element("div", "kf-sheet-member");
		columns.append(pane);
		const stage = sheetStage(t, member.look, renderer);
		// An item dragged out of one grid lands where it is dropped in the other: the body's or the backpack's.
		const backpack = sheetInventory(
			pane,
			t,
			member.inventory,
			refreshProfile,
			() => stage.dress(member.worn()),
			{
				elsewhere(id, x, y, rotated) {
					const to = body?.inventory.aim(x, y, rotated);
					const done = to !== undefined && !!loot?.give(index, id, to);
					if (done) body?.inventory.render();
					return done;
				},
			},
		);
		const body = loot && {
			inventory: sheetInventory(
				pane,
				t,
				loot.inventory,
				() => {},
				() => {},
				{
					plain: true,
					elsewhere(id, x, y, rotated) {
						const to = backpack.aim(x, y, rotated);
						const done = to !== undefined && loot.take(index, id, to);
						if (done) backpack.render();
						return done;
					},
				},
			),
			root: element("section", "kf-sheet-loot"),
		};
		if (body && loot) {
			const slots = element("div", "kf-sheet-loot-slots");
			slots.append(...loot.inventory.slots.map(body.inventory.slot));
			body.root.setAttribute("aria-label", loot.name);
			body.root.append(
				element("h2", "", loot.name),
				slots,
				body.inventory.root,
			);
		}
		const panels = Object.fromEntries(
			pages.map(([key]) => {
				const panel = element("div", "kf-sheet-page");
				panel.dataset.page = key;
				panel.setAttribute("role", "tabpanel");
				panel.setAttribute("aria-labelledby", `kf-sheet-tab-${key}`);
				pane.append(panel);
				return [key, panel];
			}),
		) as unknown as Record<Page, HTMLElement>;
		function refreshProfile() {
			const profile = member.profile();
			stage.wounds(profile);
			// The one live figure stands on the page that is showing.
			const onWounds = page === "wounds";
			panels.equipment.replaceChildren(
				body?.root ??
					sheetEquipment(
						t,
						profile,
						member.inventory.slots,
						backpack.slot,
						onWounds ? element("div") : stage.root,
					),
				backpack.root,
			);
			panels.skills.replaceChildren(sheetSkills(t, profile));
			// Bandages first; herbs when they are all that is left.
			const remedy = ["bandages", "herbs"]
				.map((kind) =>
					member.inventory.items.find((item) => item.kind === kind),
				)
				.find(Boolean);
			panels.wounds.replaceChildren(
				sheetWounds(
					t,
					profile,
					onWounds ? stage.root : element("div"),
					remedy && (() => backpack.use(remedy.id)),
					remedy?.kind === "herbs" ? "sheetTreatHerbs" : "sheetTreat",
				),
			);
		}
		return { pane, refreshProfile, backpack, body, stage, panels };
	});

	function turn(next: Page) {
		page = next;
		for (const [index, [key]] of pages.entries()) {
			tabButtons[index]?.setAttribute("aria-selected", String(key === page));
			tabButtons[index]?.setAttribute("tabindex", key === page ? "0" : "-1");
		}
		for (const { panels } of panes)
			for (const [key, panel] of Object.entries(panels))
				panel.hidden = key !== page;
		panes[active]?.refreshProfile();
	}

	function show(index: number) {
		const member = squad[index];
		const pane = panes[index];
		if (!member || !pane) return;
		active = index;
		const profile = member.profile();
		name.textContent = member.name;
		details.textContent = msg("sheetIdentity", {
			age: profile.age,
			origin: msg(origins[profile.origin][member.body]),
			trade: msg(trades[profile.trade][member.body]),
		});
		for (const [position, { pane }] of panes.entries())
			pane.hidden = position !== index;
		pane.refreshProfile();
		pane.backpack.render();
		pane.body?.inventory.render();
		void pane.stage.start();
	}

	// Tab steps through the company, Shift+Tab back, except out of the search field.
	dialog.addEventListener("keydown", (event) => {
		if (
			event.key !== "Tab" ||
			squad.length < 2 ||
			(event.target instanceof HTMLElement && event.target.closest("input"))
		)
			return;
		event.preventDefault();
		show((active + (event.shiftKey ? -1 : 1) + squad.length) % squad.length);
		const grid = panes[active]?.pane.querySelector<HTMLElement>(
			".kf-sheet-grid:not([hidden])",
		);
		(page === "equipment" && grid ? grid : close).focus();
	});
	// The roster stays in view below the sheet: a click on a member's tile shows that member.
	dialog.addEventListener("click", (event) => {
		if (event.target !== dialog) return;
		const { clientX: x, clientY: y } = event;
		const own = dialog.getBoundingClientRect();
		if (x >= own.left && x < own.right && y >= own.top && y < own.bottom)
			return;
		const tile = [
			...document.querySelectorAll<HTMLElement>(
				".kf-company__tile[data-member]",
			),
		].find((entry) => {
			const box = entry.getBoundingClientRect();
			return x >= box.left && x < box.right && y >= box.top && y < box.bottom;
		});
		const index = Number(tile?.dataset.member);
		if (tile && squad[index]) show(index);
	});
	turn(page);
	show(active);
	// The key that opens the sheet closes it again, unless the player is typing.
	dialog.addEventListener("keydown", (event) => {
		const target = event.target;
		if (
			event.key.toLowerCase() !== "i" ||
			event.ctrlKey ||
			event.metaKey ||
			event.altKey ||
			event.repeat ||
			(target instanceof HTMLElement &&
				(target.isContentEditable || target.closest("input, select, textarea")))
		)
			return;
		event.preventDefault();
		dialog.close();
	});
	const previous = document.activeElement;
	dialog.addEventListener(
		"close",
		() => {
			for (const { stage } of panes) stage.dispose();
			dialog.remove();
			onClose();
			if (previous instanceof HTMLElement)
				previous.focus({ preventScroll: true });
		},
		{ once: true },
	);
	document.body.append(dialog);
	dialog.showModal();
}
