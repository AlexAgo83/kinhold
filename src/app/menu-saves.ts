import type { MenuSave } from "../ui/load-menu";
import { listSaves } from "./ford-save";

/** The saved games as the load list shows them. */
export function menuSaves(): MenuSave[] {
	return listSaves().map(({ save, ...slot }) => ({
		...slot,
		name: save.company[save.selected]?.character?.name,
		day: save.day,
		hour: save.hour,
	}));
}
