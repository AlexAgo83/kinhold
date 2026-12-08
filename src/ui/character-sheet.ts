import type { PlainMessage, Translator } from "./catalogs/format-message";
import { origins, trades } from "./character-identity";
import { sheetInventory } from "./character-sheet-inventory";
import type { SheetMember } from "./character-sheet-model";
import {
	sheetAttributes,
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
) {
	const msg = t.formatMessage;
	const dialog = element("dialog", "kf-sheet kf-paper");
	dialog.setAttribute("aria-label", msg("sheetTitle"));
	const header = element("header", "kf-sheet-header");
	const identity = element("div", "kf-sheet-identity");
	const name = element("h1");
	const details = element("p");
	identity.append(name, details);
	const chips = element("div", "kf-sheet-chips");
	// Members only get tabs of their own when there is more than one.
	const members = element("div", "kf-sheet-members");
	members.setAttribute("role", "group");
	members.setAttribute("aria-label", msg("sheetSquad"));
	members.hidden = squad.length < 2;
	const tabs = element("div", "kf-sheet-tabs");
	tabs.setAttribute("role", "tablist");
	tabs.setAttribute("aria-label", msg("sheetTitle"));
	const close = element("button", "kf-btn kf-sheet-close", msg("sheetCross"));
	close.type = "button";
	close.autofocus = true;
	close.setAttribute("aria-label", msg("sheetClose"));
	close.title = msg("sheetClose");
	close.addEventListener("click", () => dialog.close());
	header.append(identity, chips, members, tabs, close);
	const columns = element("div", "kf-sheet-columns");
	const footer = element("footer", "kf-sheet-footer", msg("sheetFooterHint"));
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
		const tab = element("button", "kf-btn", member.name);
		tab.type = "button";
		tab.addEventListener("click", () => show(index));
		members.append(tab);
		columns.append(pane);
		const stage = sheetStage(t, member.look, renderer);
		const backpack = sheetInventory(
			pane,
			t,
			member.inventory,
			refreshProfile,
			() => stage.dress(member.worn()),
		);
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
		return { pane, tab, refreshProfile, backpack, stage, panels };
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
		for (const [position, { tab, pane }] of panes.entries()) {
			tab.setAttribute("aria-pressed", String(position === index));
			pane.hidden = position !== index;
		}
		chips.replaceChildren(sheetAttributes(t, profile));
		pane.refreshProfile();
		pane.backpack.render();
		void pane.stage.start();
	}

	members.addEventListener("keydown", (event) => {
		const delta =
			event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
		if (!delta) return;
		event.preventDefault();
		show((active + delta + squad.length) % squad.length);
		panes[active]?.tab.focus();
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
