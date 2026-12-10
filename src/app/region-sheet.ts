import type { MapPoint } from "../sim/point";
import type { Translator } from "../ui/catalogs/format-message";
import { openCharacterSheet } from "../ui/character-sheet";
import type { SheetLoot } from "../ui/character-sheet-model";
import { sheetRenderer } from "./region-card";
import type { regionCompany } from "./region-company";
import type { regionSounds } from "./region-sounds";

type Deps = {
	translator: Translator;
	company: ReturnType<typeof regionCompany>;
	sounds: ReturnType<typeof regionSounds>;
	player: () => MapPoint;
	drop: (
		id: string,
		pack: ReturnType<typeof regionCompany>[number]["fieldCharacter"]["pack"],
	) => boolean;
	/** The loose items within reach, and picking one up into a member's pack. */
	nearby: () => readonly { id: string; kind: string }[];
	pickUp: (
		id: string,
		pack: ReturnType<typeof regionCompany>[number]["fieldCharacter"]["pack"],
	) => boolean;
	lowQuality: boolean;
	/** Roster index of the member whose sheet opens first. */
	start: number;
	closed: () => void;
	/** A body being searched, shown beside the backpack. */
	loot?: SheetLoot;
	/** Whether a member (by roster index) sits by the lit fire, where food can be cooked. */
	warm?: (index: number) => boolean;
};

/** Opens the sheet of every member of the company; `closed` runs when it is dismissed. */
export function openCompanySheet(deps: Deps) {
	const { translator, company, sounds } = deps;
	sounds.page();
	openCharacterSheet(
		translator,
		company.map(({ fieldCharacter, name, orders }, index) =>
			sounds.used(
				fieldCharacter.sheet(
					name(translator.formatMessage),
					deps.player,
					(id) => deps.drop(id, fieldCharacter.pack),
					// Raw food cooks at work, or by the company's lit fire.
					() => orders.task === "working" || (deps.warm?.(index) ?? false),
					{
						items: deps.nearby,
						take: (id) => deps.pickUp(id, fieldCharacter.pack),
					},
				),
			),
		),
		deps.closed,
		sheetRenderer(deps.lowQuality),
		deps.start,
		deps.loot,
	);
}
