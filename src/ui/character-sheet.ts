import type { Translator } from "./catalogs/format-message";
import { sheetInventory } from "./character-sheet-inventory";
import type { SheetMember } from "./character-sheet-model";
import { sheetCharacteristics, sheetProfile } from "./character-sheet-profile";
import { element } from "./dom";
import "./character-sheet.css";

const origins = {
	thistlewake: "sheetOriginThistlewake",
	gleaner: "sheetOriginGleaner",
	ferryman: "sheetOriginFerryman",
} as const;
const trades = {
	scout: "sheetTradeScout",
	herbalist: "sheetTradeHerbalist",
	carpenter: "sheetTradeCarpenter",
	hunter: "sheetTradeHunter",
} as const;

export function openCharacterSheet(
	t: Translator,
	squad: readonly SheetMember[],
	onClose: () => void,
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
	tabs.setAttribute("role", "group");
	tabs.setAttribute("aria-label", msg("sheetSquad"));
	const close = element("button", "kf-btn kf-sheet-close", msg("sheetCross"));
	close.type = "button";
	close.autofocus = true;
	close.setAttribute("aria-label", msg("sheetClose"));
	close.title = msg("sheetClose");
	close.addEventListener("click", () => dialog.close());
	header.append(identity, tabs, close);
	const columns = element("div", "kf-sheet-columns");
	dialog.append(header, columns);

	let active = 0;
	const panes = squad.map((member, index) => {
		const pane = element("div", "kf-sheet-member");
		const tab = element("button", "kf-btn", member.name);
		tab.type = "button";
		tab.addEventListener("click", () => show(index));
		tabs.append(tab);
		columns.append(pane);
		const backpack = sheetInventory(pane, t, member.inventory, refreshProfile);
		const character = element("div");
		const characteristics = element("div");
		pane.append(character, characteristics, backpack.root);
		function refreshProfile() {
			const profile = member.profile();
			character.replaceChildren(
				sheetProfile(t, profile, member.inventory.slots, backpack.slot),
			);
			characteristics.replaceChildren(sheetCharacteristics(t, profile));
		}
		return { pane, tab, refreshProfile, backpack };
	});

	function show(index: number) {
		const member = squad[index];
		const pane = panes[index];
		if (!member || !pane) return;
		active = index;
		const profile = member.profile();
		name.textContent = member.name;
		details.textContent = msg("sheetIdentity", {
			age: profile.age,
			origin: msg(origins[profile.origin]),
			trade: msg(trades[profile.trade]),
		});
		for (const [position, { tab, pane }] of panes.entries()) {
			tab.setAttribute("aria-pressed", String(position === index));
			pane.hidden = position !== index;
		}
		pane.refreshProfile();
		pane.backpack.render();
	}

	tabs.addEventListener("keydown", (event) => {
		const delta =
			event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
		if (!delta) return;
		event.preventDefault();
		show((active + delta + squad.length) % squad.length);
		panes[active]?.tab.focus();
	});
	show(active);
	const previous = document.activeElement;
	dialog.addEventListener(
		"close",
		() => {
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
