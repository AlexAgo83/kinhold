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
		journal(message: JournalEntry["message"], point: MapPoint): void;
	},
) {
	return stored.map(({ character, sheet, position, heading }) => {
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
				),
			() => orders?.resting ?? false,
		);
		orders = fieldOrders(fieldCharacter.paceFactor, fieldCharacter.complete);
		const own = orders;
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
			/** Ends a rest once the member is fully rested; true when it did. */
			wake() {
				if (!own.resting || fieldCharacter.needs().fatigue > 0) return false;
				own.wake();
				return true;
			},
		};
	});
}

/** Wakes every member who is fully rested, with a journal line where they stand. */
export function wakeRested(
	company: ReturnType<typeof regionCompany>,
	journal: (message: JournalEntry["message"], point: MapPoint) => void,
	places: () => { position: MapPoint }[],
) {
	company.forEach((member, index) => {
		const place = member.wake() && places()[index];
		if (place)
			journal(
				(msg) => msg("hudEventRested", { name: member.name(msg) }),
				place.position,
			);
	});
}
