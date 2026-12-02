import { button } from "./button";
import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { gauge } from "./gauge";
import { panel } from "./panel";
import { type SquadPortrait, squadPortraits } from "./squad-portraits";

export function fordCompany(
	translator: Translator,
	size: number,
	select: (id: number) => void,
	group: () => void,
) {
	const roster = element("div", "kf-ford-roster");
	const updatePortraits = squadPortraits(translator, roster, select);
	function need(label: PlainMessage) {
		const meter = gauge(translator, {
			label,
			value: size,
			max: size,
			danger: 1,
		});
		let previous = size;
		return {
			root: meter.root,
			update(value: number) {
				const next = Math.min(size, value);
				if (next === previous) return;
				previous = next;
				meter.setValue(next);
			},
		};
	}
	const meal = need("fordMeal");
	const care = need("fordWithoutBleeding");
	const company = panel(translator, {
		dismissible: false,
		title: "squadTitle",
		rows: [
			button(translator, { label: "fordCompanyGroup", onPress: group }).root,
			meal.root,
			care.root,
			roster,
		],
	});
	company.open();

	return {
		root: company.root,
		update(view: {
			portraits: readonly SquadPortrait[];
			selected: ReadonlySet<number>;
			eligible: ReadonlySet<number>;
			controlled?: number;
			highlightMember?: number;
			highlightNeeds: boolean;
			food: number;
			withoutBleeding: number;
		}) {
			meal.root.classList.toggle(
				"kf-ford-highlight",
				view.highlightNeeds && view.food < size,
			);
			care.root.classList.toggle(
				"kf-ford-highlight",
				view.highlightNeeds && view.withoutBleeding < size,
			);
			meal.update(view.food);
			care.update(view.withoutBleeding);
			updatePortraits(view.portraits, view);
		},
	};
}
