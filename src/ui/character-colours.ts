/**
 * Hair and iris colours, `#rrggbb` at mid tone, as the renderer draws them (src/render/figure-colours.ts
 * holds the same lists). Hair runs through blacks, browns, reds, blondes, greys and whites.
 */
export const hairColours = [
	"#141110",
	"#1f1814",
	"#38281d",
	"#513a2a",
	"#5a4230",
	"#6b4a33",
	"#7d5a3c",
	"#8f6b48",
	"#6c4128",
	"#7a3318",
	"#9a4a22",
	"#b5602e",
	"#815835",
	"#a4784a",
	"#c49a62",
	"#d8b880",
	"#e6d2a6",
	"#79583f",
	"#5e5a56",
	"#85807a",
	"#a8a39c",
	"#c9c5bf",
	"#e4e1dc",
] as const;
export const eyeColours = [
	"#2e1d12",
	"#674a2e",
	"#8a6a2e",
	"#a87a2a",
	"#5d8a4a",
	"#6f8570",
	"#4a7bb0",
	"#7aa5cf",
	"#8a949c",
	"#3a3634",
] as const;
/** The six hair tones characters stored as an index before the palette; each keeps exactly its look. */
export const legacyHairColours = [
	"#38281d",
	"#513a2a",
	"#5a4230",
	"#6c4128",
	"#815835",
	"#79583f",
] as const;

const colour = (value: unknown) =>
	typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
		? value.toLowerCase()
		: undefined;

/**
 * A stored character with well-formed `#rrggbb` hair and iris colours or none, the old hair tone index
 * read as its colour. Stored characters come from the player's storage, so nothing else is trusted.
 */
export function withColours<T extends object>(stored: T): T {
	const { hairTone, ...rest } = stored as T & {
		hairTone?: unknown;
		hairColour?: unknown;
		eyeColour?: unknown;
	};
	const legacy =
		typeof hairTone === "number" ? legacyHairColours[hairTone] : undefined;
	return {
		...rest,
		hairColour: colour(rest.hairColour) ?? legacy,
		eyeColour: colour(rest.eyeColour),
	} as T;
}
