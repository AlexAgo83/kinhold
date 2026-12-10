import type { PlainMessage, Translator } from "./catalogs/format-message";
import {
	layerDensities,
	type SkinLayers,
	scarPlaces,
	skinColours,
} from "./character-colours";
import type { Character } from "./character-creator";
import { swatchGrid } from "./character-creator-swatches";
import { element } from "./dom";
import { stepper } from "./settings-stepper";

const densityLabels = [
	"creatorDensityLight",
	"creatorDensityMedium",
	"creatorDensityStrong",
] as const satisfies readonly PlainMessage[];
const scarLabels = {
	face: "creatorScarFace",
	arm: "creatorScarArm",
	torso: "creatorScarTorso",
} as const satisfies Record<(typeof scarPlaces)[number], PlainMessage>;

/**
 * The creator's skin section: the tone swatches, then each layer with its choices, none first. Layers
 * stack: freckles, one scar and body hair may all be worn at once.
 */
export function skinSection(
	translator: Translator,
	character: Character,
	changed: () => void,
) {
	const { formatMessage: msg } = translator;
	const root = element("div", "kf-creator__skin");
	const tones = swatchGrid(translator, "creatorSkinTone", skinColours, {
		get: () => character.skinColour,
		set: (colour) => {
			character.skinColour = colour;
			changed();
		},
	});
	root.append(tones.root);
	function setLayer<Key extends keyof SkinLayers>(
		key: Key,
		value: SkinLayers[Key] | "",
	) {
		const layers: SkinLayers = { ...character.skinLayers };
		if (value === "") delete layers[key];
		else layers[key] = value;
		character.skinLayers = Object.keys(layers).length ? layers : undefined;
		changed();
	}
	const none = ["", msg("creatorNone")] as const;
	const densities = [
		none,
		...layerDensities.map(
			(level, index) =>
				[level, msg(densityLabels[index] ?? "creatorNone")] as const,
		),
	];
	const steppers = [
		stepper<number | "">(
			translator,
			"creatorFreckles",
			densities,
			() => character.skinLayers?.freckles ?? "",
			(value) => {
				setLayer("freckles", value);
				steppers[0]?.update();
			},
		),
		stepper<SkinLayers["scar"] | "">(
			translator,
			"creatorScar",
			[
				none,
				...scarPlaces.map((place) => [place, msg(scarLabels[place])] as const),
			],
			() => character.skinLayers?.scar ?? "",
			(value) => {
				setLayer("scar", value);
				steppers[1]?.update();
			},
		),
		stepper<number | "">(
			translator,
			"creatorBodyHair",
			densities,
			() => character.skinLayers?.bodyHair ?? "",
			(value) => {
				setLayer("bodyHair", value);
				steppers[2]?.update();
			},
		),
	];
	root.append(...steppers.map((row) => row.root));
	return {
		root,
		update() {
			tones.update();
			for (const row of steppers) row.update();
		},
	};
}
