/**
 * Hair, iris and skin colours, `#rrggbb` at mid tone, as the renderer draws them (src/render/figure-colours.ts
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
/** Skin tones as they show in daylight, very pale to very deep, each step cool, neutral and warm. */
export const skinColours = [
	"#f3dcd4",
	"#f2dccb",
	"#f1dcc0",
	"#e9c5b5",
	"#e8c4a6",
	"#e6c597",
	"#d9a996",
	"#d6aa88",
	"#d4ac7c",
	"#c08d7a",
	"#bf8f6c",
	"#bf9160",
	"#a06a5c",
	"#a1704f",
	"#a27547",
	"#7d4d43",
	"#7e5139",
	"#805730",
	"#4a2d28",
	"#4a2e1f",
] as const;
/** The palette tone closest to each of the six skin tones characters stored as an index before it. */
export const legacySkinColours = [
	"#e6c597",
	"#e6c597",
	"#d6aa88",
	"#c08d7a",
	"#bf9160",
	"#a1704f",
] as const;

/** Skin layers, each optional: freckles and body hair by density (1 to 3), one scar by where it lies. */
export type SkinLayers = {
	freckles?: number;
	scar?: (typeof scarPlaces)[number];
	bodyHair?: number;
};
export const scarPlaces = ["face", "arm", "torso"] as const;
export const layerDensities = [1, 2, 3] as const;

/** Layers for a generated person: a few freckles, the odd scar, body hair on some men; none if empty. */
export function randomSkinLayers(next: () => number, man: boolean) {
	const layers: SkinLayers = {};
	if (next() < 0.2) layers.freckles = 1 + Math.floor(next() * 3);
	if (next() < 0.12) layers.scar = scarPlaces[Math.floor(next() * 3)];
	if (man && next() < 0.45) layers.bodyHair = 1 + Math.floor(next() * 3);
	return Object.keys(layers).length ? layers : undefined;
}

const density = (value: unknown) =>
	layerDensities.find((level) => level === value);

/** Well-formed skin layers from untrusted storage; unknown or out of range ones are dropped. */
export function skinLayers(stored: unknown): SkinLayers | undefined {
	if (!stored || typeof stored !== "object") return undefined;
	const { freckles, scar, bodyHair } = stored as Record<string, unknown>;
	const layers: SkinLayers = {
		freckles: density(freckles),
		scar: scarPlaces.find((place) => place === scar),
		bodyHair: density(bodyHair),
	};
	for (const key of Object.keys(layers) as (keyof SkinLayers)[])
		if (layers[key] === undefined) delete layers[key];
	return Object.keys(layers).length ? layers : undefined;
}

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
 * A stored character with well-formed `#rrggbb` skin, hair and iris colours or none, the old skin and hair
 * tone indices read as their colours, and only known skin layers. Stored characters come from the
 * player's storage, so nothing else is trusted.
 */
export function withColours<T extends object>(stored: T): T {
	const { hairTone, skin, ...rest } = stored as T & {
		hairTone?: unknown;
		skin?: unknown;
		skinColour?: unknown;
		hairColour?: unknown;
		eyeColour?: unknown;
		skinLayers?: unknown;
	};
	const legacy = (list: readonly string[], index: unknown) =>
		typeof index === "number" ? list[index] : undefined;
	return {
		...rest,
		skinColour: colour(rest.skinColour) ?? legacy(legacySkinColours, skin),
		hairColour: colour(rest.hairColour) ?? legacy(legacyHairColours, hairTone),
		eyeColour: colour(rest.eyeColour),
		skinLayers: skinLayers(rest.skinLayers),
	} as T;
}
