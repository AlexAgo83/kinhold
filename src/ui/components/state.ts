export const glyphForState = {
	calm: "round",
	shaken: "triangle",
	breaking: "diamond",
} as const;

export type MindState = keyof typeof glyphForState;

export function limitLevel(value: number): number {
	return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

export function gaugeState(value: number, dangerBelow: number, spill: boolean) {
	return { low: limitLevel(value) < limitLevel(dangerBelow), spill };
}

export function selectOrder<Id extends string>(
	orders: readonly Id[],
	current: Id | undefined,
	requested: Id,
): Id | undefined {
	return orders.includes(requested) ? requested : current;
}
