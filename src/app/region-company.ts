import { fieldOrders } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";
import type { Translator } from "../ui/catalogs/format-message";
import { statisticLabels } from "../ui/character-sheet-profile";
import type { JournalEntry } from "../ui/region-hud-panels";
import { fieldCharacterSession } from "./field-character-session";
import type { CompanySave } from "./ford-save";
import { regionCard } from "./region-card";

/** A member as the session starts it: from a save, or a new game's single character without a place. */
export type StartingMember = Pick<CompanySave, "character" | "sheet"> &
	Partial<Pick<CompanySave, "position" | "heading">>;

/** Builds each member's sheet, card and orders, in roster order. */
export function regionCompany(
	stored: readonly StartingMember[],
	startingHour: number,
	gameHours: () => number,
	session: {
		translator: () => Translator;
		lowPreset: () => boolean;
		changed: () => void;
		journal(
			message: JournalEntry["message"],
			point: MapPoint,
			who?: JournalEntry["who"],
		): void;
		/** Whether the member (by roster index) sits by the company's lit fire. */
		warm?: (index: number) => boolean;
	},
	/** The roster index of the first of `stored`: a recruit joins after those already in the company. */
	first = 0,
) {
	return stored.map(({ character, sheet, position, heading }, place) => {
		const index = first + place;
		const name = (msg: Translator["formatMessage"]) =>
			character?.name ?? msg("varn");
		let orders: ReturnType<typeof fieldOrders> | undefined;
		const fieldCharacter = fieldCharacterSession(
			character,
			startingHour,
			sheet,
			gameHours,
			(event, point) =>
				session.journal(
					(msg) =>
						msg("sheetLevelRise", {
							name: name(msg),
							statistic: msg(statisticLabels[event.statistic]),
							level: event.level,
						}),
					point,
					name,
				),
			() => orders?.restPose,
			() => session.warm?.(index) ?? false,
			() => orders?.swimming ?? false,
		);
		orders = fieldOrders(fieldCharacter.paceFactor, fieldCharacter.complete);
		const own = orders;
		let starving = false;
		return {
			character,
			name,
			spawn: position && { position, heading: heading ?? 0 },
			fieldCharacter,
			card: regionCard(
				character,
				fieldCharacter,
				session.translator,
				session.lowPreset,
				session.changed,
			),
			orders: own,
			/** Checks the body once a frame: death, the stomach running empty, waking rested. Returns what to journal. */
			watch() {
				if (own.down) return;
				if (fieldCharacter.dead()) {
					// shortcut: control stays on a dead leader until the player picks another; hand it over once companies grow.
					own.fall();
					return "hudEventDied";
				}
				const { hunger, fatigue } = fieldCharacter.needs();
				if (hunger <= 0 !== starving) {
					starving = hunger <= 0;
					if (starving) return "hudEventStarving";
				}
				if (own.resting && fatigue <= 0) {
					own.wake();
					return "hudEventRested";
				}
			},
		};
	});
}

/** Watches every member, with a journal line where they stand; true once the whole company is dead. */
export function watchCompany(
	company: ReturnType<typeof regionCompany>,
	journal: (
		message: JournalEntry["message"],
		point: MapPoint,
		who?: JournalEntry["who"],
	) => void,
	places: () => { position: MapPoint }[],
) {
	company.forEach((member, index) => {
		const event = member.watch();
		const place = event && places()[index];
		if (event && place)
			journal(
				(msg) => msg(event, { name: member.name(msg) }),
				place.position,
				member.name,
			);
	});
	return company.every(({ orders }) => orders.down);
}

/** The roster tiles in company order; `selected` holds the roster indices of the selected members. */
export const companyRoster = (
	company: ReturnType<typeof regionCompany>,
	msg: Translator["formatMessage"],
	selected: ReadonlySet<number>,
	marks?: { fighting(index: number): boolean; down(index: number): boolean },
) =>
	company.map(({ card, name, orders }, index) => ({
		...card.member(
			name(msg),
			orders.gait,
			selected.has(index),
			card.condition(),
		),
		id: String(index),
		fighting: marks?.fighting(index) ?? false,
		down: orders.down || (marks?.down(index) ?? false),
	}));
