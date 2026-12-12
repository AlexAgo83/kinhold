import type { MenuSave } from "../ui/load-menu";
import { listSaves } from "./ford-save";

/** The saved games as the load list shows them. */
export function menuSaves(): MenuSave[] {
	return listSaves().map(({ save, label, ...slot }) => ({
		...slot,
		name: label ?? save.company[save.selected]?.character?.name,
		renamable: slot.id !== "legacy",
		members: save.company.flatMap(({ character }) =>
			character?.name ? [character.name.charAt(0).toLocaleUpperCase()] : [],
		),
		day: save.day,
		hour: save.hour,
	}));
}
