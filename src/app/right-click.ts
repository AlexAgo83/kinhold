/** What a right click does: the primary action of what lies under the pointer, as its hover cursor shows. */
export type RightClick =
	| { type: "attack"; dog: number }
	| { type: "member"; index: number }
	| { type: "loot"; id: string }
	| { type: "move" };

/**
 * The hovered thing's key (src/render/region-hover.ts: `dog-<n>`, `member-<n>` or a loot id) to the action a
 * right click takes. A hostile is attacked by a selection, another member is talked to (traded with, searched
 * or tended, as its cursor says), loot gets its default action; the leader itself and the bare ground take a
 * move order. A queued order (Shift) always moves.
 */
export function rightClick(
	key: string | undefined,
	{
		leader,
		selected,
		queue,
	}: { leader: number; selected: boolean; queue?: boolean },
): RightClick {
	if (!key || queue) return { type: "move" };
	const [, kind, number] = /^(dog|member)-(\d+)$/.exec(key) ?? [];
	if (kind === "dog")
		return selected
			? { type: "attack", dog: Number(number) }
			: { type: "move" };
	if (kind === "member")
		return Number(number) === leader
			? { type: "move" }
			: { type: "member", index: Number(number) };
	return { type: "loot", id: key };
}
