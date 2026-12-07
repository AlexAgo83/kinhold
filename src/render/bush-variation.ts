/** What a berry bush or an herb patch shows: fruit or flowers, the green beginnings of them, or nothing. */
export type Fruit = "ripe" | "unripe" | "bare";

/**
 * A crop's state from its contents and regrowth: bearing while it holds items, bare once picked, and unripe
 * over the second half of its regrowth, so the green berries show before they turn red.
 */
export function fruitOf(
	items: number,
	regrowsAt: number | undefined,
	now: number,
	regrowth: number,
): Fruit {
	if (items > 0) return "ripe";
	if (regrowsAt === undefined) return "bare";
	return regrowsAt - now <= regrowth / 2 ? "unripe" : "bare";
}

/** A stable 32-bit seed from a loot id: the same bush always grows the same way. */
function seedOf(id: string) {
	let hash = 0x811c9dc5;
	for (let index = 0; index < id.length; index++)
		hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193);
	return hash >>> 0;
}

/** A small seeded generator (mulberry32) of values in [0, 1). */
function generator(seed: number) {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
	};
}

/** The Poly Haven shrubs a berry bush grows from, and the plants an herb patch gathers. */
// shrub_02 is a hedge row six metres long: too long for a spray.
export const shrubModels = ["shrub_03", "shrub_04"] as const;
export const herbModels = [
	"fern_02",
	"nettle_plant",
	"weed_plant_02",
	"celandine_01",
	"dandelion_01",
] as const;
export type HerbModel = (typeof herbModels)[number];
/** The flowering stems: they show only while the patch is ripe. */
export const flowering = (model: HerbModel) =>
	model === "celandine_01" || model === "dandelion_01";

/** Leaf tints a plant is multiplied by, from a fresh green to a dry olive. */
export const tints = ["#ffffff", "#e6f0c8", "#d8e2b8", "#f2e6c4"] as const;

/** One berry bush's look: which shrub, how tall and wide, its turn and its tint. */
export function bushLook(id: string) {
	const random = generator(seedOf(id));
	return {
		model: shrubModels[Math.floor(random() * shrubModels.length)] ?? "shrub_03",
		height: 0.95 + random() * 0.4,
		stretch: 0.85 + random() * 0.3,
		/** How far the crown reaches from the stem, in metres. */
		radius: 0.5 + random() * 0.2,
		turn: random() * Math.PI * 2,
		tint: Math.floor(random() * tints.length),
		/** Seed for the berries' places, kept apart so the bush's shape does not move them. */
		berries: Math.floor(random() * 4_294_967_296),
	};
}

/**
 * Where the berries hang, as fractions of the shrub's bounds: up its height (in its upper two thirds), round
 * its side (radians) and out from its axis (most near the outside of the leaves). `count` falls with the
 * vegetation setting.
 */
export function berrySpots(seed: number, count: number) {
	const random = generator(seed);
	return Array.from({ length: count }, (_, index) => ({
		up: 0.3 + random() * 0.6,
		around: index * 2.399 + random() * 0.6,
		out: 0.7 + random() * 0.25,
	}));
}

/** An herb patch: four to six plants, at least one fern or nettle and one flowering stem, a metre across. */
export function herbLook(id: string) {
	const random = generator(seedOf(id));
	const count = 4 + Math.floor(random() * 3);
	const plants = Array.from({ length: count }, (_, index) => {
		const model: HerbModel =
			index === 0
				? random() < 0.5
					? "fern_02"
					: "nettle_plant"
				: index === 1
					? random() < 0.5
						? "celandine_01"
						: "dandelion_01"
					: (herbModels[Math.floor(random() * herbModels.length)] ?? "fern_02");
		const turn = index * 2.399 + random() * 0.8;
		const reach = index === 0 ? 0 : 0.18 + random() * 0.32;
		return {
			model,
			x: Math.cos(turn) * reach,
			z: Math.sin(turn) * reach,
			height: flowering(model) ? 0.3 + random() * 0.2 : 0.4 + random() * 0.35,
			turn: random() * Math.PI * 2,
		};
	});
	return { plants, tint: Math.floor(random() * tints.length) };
}
