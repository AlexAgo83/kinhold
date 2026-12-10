export type MindState = "steady" | "calm" | "shaken" | "breaking";

export const stateGlyphs = {
	steady: "round",
	calm: "round",
	shaken: "triangle",
	breaking: "diamond",
} as const satisfies Record<MindState, string>;

export function level(value: number, max: number): number {
	return Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0;
}

export function gaugeState(
	value: number,
	danger: number | undefined,
	spill: boolean,
) {
	if (spill) return "spill";
	return danger !== undefined && value < danger ? "low" : "normal";
}

const orderKeys = ["move", "attack", "guard", "work", "retreat"] as const;
export type Order = (typeof orderKeys)[number];

export function orderForShortcut(key: string): Order | undefined {
	return /^F[1-5]$/.test(key) ? orderKeys[Number(key.slice(1)) - 1] : undefined;
}

export function strongest<T extends { strength: number }>(
	items: readonly T[],
): T[] {
	return [...items].sort((a, b) => b.strength - a.strength).slice(0, 3);
}
