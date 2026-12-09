/**
 * Worn pieces grouped by slot, for the Studio's Equipment tab.
 *
 * A piece is named for its kind (`helmet`, `tunic`) and, when there are several of a kind, for its variant
 * after a dash (`helmet-kettle`, `helmet-nasal`): every piece sharing the kind before the dash is one slot,
 * and a slot holds at most one piece. A weapon is listed as `<kind>:<slot>` and is its own slot.
 */
type SlotChoice = { name: string; kind: string; variant: string };
export type Slot = { id: string; kind: string; choices: SlotChoice[] };

/** The kind of a piece without its slot suffix or its variant: `helmet-kettle` and `sword:left` give `helmet`, `sword`. */
export const pieceKind = (name: string) =>
	(name.split(":")[0] ?? name).split("-")[0] ?? name;

/** The whole kind of a piece, variant included, as its label is named: `helmet-kettle`. */
const pieceVariantKind = (name: string) => name.split(":")[0] ?? name;

export function equipmentSlots(pieces: readonly string[]): Slot[] {
	const slots = new Map<string, Slot>();
	for (const name of pieces) {
		const kind = pieceKind(name);
		// A weapon belongs to the slot it is sheathed in: two swords make two slots.
		const id = name.includes(":") ? name : kind;
		const slot = slots.get(id) ?? { id, kind, choices: [] };
		slot.choices.push({
			name,
			kind: pieceVariantKind(name),
			variant: pieceVariantKind(name).slice(kind.length + 1),
		});
		slots.set(id, slot);
	}
	return [...slots.values()];
}
