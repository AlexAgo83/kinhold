/** The loot the player picked with a left click: client state only, the simulation never sees it. */
export function lootSelection(changed: (id: string | undefined) => void) {
	let selected: string | undefined;
	const set = (id?: string) => {
		if (id === selected) return;
		selected = id;
		changed(id);
	};
	return {
		get id() {
			return selected;
		},
		select: set,
		clear: () => set(),
		/** Keeps the selection while its loot is still in the world, and drops it once it is gone. */
		keep(present: readonly { id: string }[]) {
			if (selected && !present.some(({ id }) => id === selected)) set();
		},
	};
}
