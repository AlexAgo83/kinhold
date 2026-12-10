import type { FaceShape } from "./face-shape";
import { hairPalette, skinPalette } from "./figure-colours";
import type { Proportions } from "./figure-proportions";
import type { SkinLayers } from "./skin-paint";

type Role = "company" | "villager" | "raider";

/** What the generated figure files offer, read from their nodes and clips. */
export type FigureParts = {
	heads: readonly string[];
	hairs: readonly string[];
	beards: readonly string[];
	clips: readonly string[];
};

export type FigureLook = {
	proportions: Proportions;
	worn: Set<string>;
	head?: string;
	hair?: string;
	beard?: string;
	/** The creator's face settings; generated people keep the modelled faces. */
	face?: FaceShape;
	work: string;
	rest: string;
	/** The standing pose this person falls into when doing nothing. */
	idle: string;
	/** `#rrggbb` skin, hair and iris colours (as made without one) and the skin layers. */
	skinColour?: string;
	hairColour?: string;
	eyeColour?: string;
	skinLayers?: SkinLayers;
};

/** Skin layers for a generated person: a few freckles, the odd scar, body hair on some men. */
function randomSkinLayers(next: () => number, man: boolean) {
	const layers: SkinLayers = {};
	if (next() < 0.2) layers.freckles = 1 + Math.floor(next() * 3);
	if (next() < 0.12)
		layers.scar = (["face", "arm", "torso"] as const)[Math.floor(next() * 3)];
	if (man && next() < 0.45) layers.bodyHair = 1 + Math.floor(next() * 3);
	return layers;
}

/** Small deterministic generator, so a resident keeps the same look at every visit. */
function random(seed: number) {
	let state = (seed * 2654435761) >>> 0 || 1;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/**
 * Draws a look for one person: build and proportions, face, hair, beard, garments by role (a raider is then
 * dressed in its own gear),
 * and which work and rest clips they favour. The same seed always gives the same person.
 */
export function figureLook(
	seed: number,
	role: Role,
	parts: FigureParts,
	bearded: boolean,
): FigureLook {
	const next = random(seed);
	const pick = <T>(list: readonly T[]) =>
		list.length ? list[Math.floor(next() * list.length)] : undefined;
	const around = (spread: number) => 1 + (next() * 2 - 1) * spread;
	// Most people sit near the middle; a few are very lean or very heavy.
	const build = Math.max(
		-0.9,
		Math.min(1, (next() + next() + next()) / 1.5 - 1),
	);
	const worn = new Set<string>(["trousers"]);
	worn.add("tunic");
	if (role !== "villager" || next() < 0.7) worn.add("boots");
	const have = (names: readonly string[]) =>
		names.filter((name) => parts.clips.includes(name));
	return {
		proportions: {
			build,
			height: around(0.05),
			legs: around(0.03),
			arms: around(0.03),
			shoulders: around(0.04),
			head: around(0.03),
		},
		worn,
		head: pick(parts.heads),
		hair: bearded && next() < 0.15 ? undefined : pick(parts.hairs),
		beard: bearded && next() < 0.5 ? pick(parts.beards) : undefined,
		work:
			pick(have(["Chop", "Harvest", "KneelWork", "Plant", "Water"])) ?? "Idle",
		rest: pick(have(["Sit", "Talk", "FoldArms", "Idle"])) ?? "Idle",
		// Half stand plainly; the others fold their arms, talk or shift as they wait.
		idle:
			next() < 0.5
				? "Idle"
				: (pick(have(["FoldArms", "Talk", "HoldLantern", "Drink"])) ?? "Idle"),
		skinColour: skinPalette[Math.floor(next() * skinPalette.length)],
		hairColour: hairPalette[Math.floor(next() * hairPalette.length)],
		skinLayers: randomSkinLayers(next, bearded),
	};
}
