import type { LootKind } from "./region-loot";

/** What the game cursor shows: one picture per action under the pointer, from the approved mockup in docs/design/cursors. */
export type CursorKind =
	| "default"
	| "move"
	| "attack"
	| "search"
	| "open"
	| "pick"
	| "heal"
	| "trade"
	| "denied";

/** The action a piece of loot offers: a lid to lift, a body or bag to search, a plant or item to pick. */
export const lootCursor = (kind: LootKind | undefined): CursorKind =>
	kind === "chest"
		? "open"
		: kind === "bag" || kind === "carcass"
			? "search"
			: "pick";

/** The action an ally offers: a fallen one is tended, a standing one trades. */
export const allyCursor = (down: boolean): CursorKind =>
	down ? "heal" : "trade";

const glyphs: Record<CursorKind, string> = {
	default: '<path d="M6 3 L6 24 L11.5 19 L15 27 L18.5 25.5 L15 18 L22 18 Z"/>',
	move: '<path d="M6 3 L6 24 L11.5 19 L15 27 L18.5 25.5 L15 18 L22 18 Z"/><path class="a" d="M20 24 h8 M25 21 l3 3 l-3 3"/>',
	attack:
		'<path class="a" d="M5 5 L21 21 M5 5 L5 11 M5 5 L11 5"/><path class="a" d="M27 5 L11 21 M27 5 L27 11 M27 5 L21 5"/><path d="M3 25 L9 19 M29 25 L23 19 M7 21 l2 2 M25 21 l-2 2"/>',
	search:
		'<circle class="a" cx="13" cy="13" r="7" fill="none"/><path class="a" d="M18 18 L27 27"/><path d="M10 13 h6 M13 10 v6"/>',
	open: '<path d="M5 14 h22 v12 h-22 Z M5 14 q0 -8 11 -8 q11 0 11 8" fill="none"/><path class="a" d="M14 18 h4 v5 h-4 Z"/>',
	pick: '<path d="M16 27 V12 M16 17 q-7 -1 -8 -9 q8 0 8 9 M16 14 q7 -1 8 -8 q-8 0 -8 8" fill="none"/><circle class="a" cx="16" cy="9" r="2"/>',
	heal: '<rect x="5" y="11" width="22" height="10" rx="2" fill="none" transform="rotate(-35 16 16)"/><path class="a" d="M16 11 v10 M11 16 h10" transform="rotate(-35 16 16)"/>',
	trade:
		'<path class="a" d="M6 11 h18 M19 6 l5 5 l-5 5"/><path d="M26 21 h-18 M13 16 l-5 5 l5 5" fill="none"/>',
	denied:
		'<circle cx="16" cy="16" r="10" fill="none"/><path class="b" d="M9 23 L23 9"/>',
};

/** Where each cursor acts: the tip of the arrow, or the middle of the picture. */
const hotspots: Partial<Record<CursorKind, [number, number]>> = {
	default: [6, 3],
	move: [6, 3],
};

const inks = {
	light: { body: "#2a2420", edge: "#ece4d2", gold: "#b8863a", red: "#9a4a30" },
	dark: { body: "#efe6d2", edge: "#1b1713", gold: "#d2a24c", red: "#d9573b" },
};

/** The CSS `cursor` value for a kind: a 32 px SVG, ink on parchment with the action in gold, in the theme's colours. */
export function cursorCss(kind: CursorKind, dark: boolean) {
	const ink = inks[dark ? "dark" : "light"];
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" ` +
		`fill="${ink.body}" stroke="${ink.edge}" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round">` +
		`<style>.a{stroke:${ink.gold};stroke-width:2.6;fill:none}.b{stroke:${ink.red};stroke-width:3}` +
		`[fill=none]{stroke:${ink.body};stroke-width:2.2}.a[fill=none]{stroke:${ink.gold}}</style>${glyphs[kind]}</svg>`;
	const [x, y] = hotspots[kind] ?? [16, 16];
	return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${kind === "denied" ? "not-allowed" : "default"}`;
}
