import type { Translator } from "./catalogs/format-message";
import type { Character } from "./character-creator";
import { element } from "./dom";
import { settingButton } from "./settings-stepper";

/** One tab per member of the group over the preview, and the button that draws the companions again. */
export function creatorMembers(
	{ formatMessage: msg }: Translator,
	members: readonly Character[],
	choose: (index: number) => void,
	reroll: () => void,
) {
	const root = element("div", "kf-creator__members");
	const tabs = element("div", "kf-creator__tabs");
	tabs.setAttribute("role", "tablist");
	tabs.setAttribute("aria-label", msg("creatorGroup"));
	const buttons = members.map((_, index) => {
		const tab = element("button", "kf-btn kf-creator__tab");
		tab.type = "button";
		tab.setAttribute("role", "tab");
		tab.addEventListener("click", () => choose(index));
		tabs.append(tab);
		return tab;
	});
	root.append(tabs);
	const again = settingButton(msg("creatorReroll"), reroll);
	return {
		root,
		again,
		/** Shows each member's current name and role, and which tab is open. */
		update(active: number) {
			for (const [index, tab] of buttons.entries()) {
				const member = members[index];
				if (!member) continue;
				const role = element(
					"small",
					"",
					index === 0
						? msg("creatorYou")
						: msg(
								member.body === "woman"
									? "creatorCompanionWoman"
									: "creatorCompanion",
							),
				);
				tab.replaceChildren(
					element("span", "", member.name || msg("creatorUnnamed")),
					role,
				);
				tab.setAttribute("aria-selected", String(index === active));
				tab.tabIndex = index === active ? 0 : -1;
			}
		},
		focus(index: number) {
			buttons[index]?.focus();
		},
	};
}
