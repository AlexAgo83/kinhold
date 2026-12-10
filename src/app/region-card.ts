import type { Exposure } from "../sim/exposure";
import { mindState } from "../sim/morale";
import type { Translator } from "../ui/catalogs/format-message";
import type { Character } from "../ui/character-creator";
import { partLabels } from "../ui/character-sheet-profile";
import type { RosterMember } from "../ui/company-roster";
import type { Stance } from "../ui/stance-bar";
import type { fieldCharacterSession } from "./field-character-session";

type Condition = {
	needs: { hunger: number; fatigue: number; morale: number };
	mind: ReturnType<typeof mindState>;
	worst: number;
	/** The worst body part's name, in the player's language. */
	part: string;
	wound?: string;
	/** A recruit's loyalty, rounded; none for those who started with the company. */
	loyalty?: number;
	/** How the member stands against the night and the rain. */
	exposure: Exposure;
};

/**
 * What the card and the company tile show of the character: the needs, the worst body part, a wound
 * label and a still face drawn from the 3D figure once per look (smaller on the low preset, where it
 * is still drawn once and cached; the initial stays until it lands).
 */
export function regionCard(
	character: Character | null,
	fieldCharacter: ReturnType<typeof fieldCharacterSession>,
	translator: () => Translator,
	lowPreset: () => boolean,
	changed: () => void,
) {
	let portrait: string | undefined;
	let portraitKey = "";
	let cached: Condition | undefined;
	let cachedAt = 0;
	return {
		get portrait() {
			return portrait;
		},
		refreshPortrait() {
			const clock = window.kinfallTestClock;
			// A browser test that drives the clock draws portraits only when it asks to: they cost a second engine on software WebGL.
			if (
				!character ||
				(import.meta.env.MODE === "browser-test" &&
					clock &&
					clock.portraits !== true)
			)
				return;
			const look = {
				body: character.body,
				proportions: character.proportions,
				worn: fieldCharacter.worn(),
				head: character.head,
				hair: character.hair,
				beard: character.beard,
				face: character.face,
				skinColour: character.skinColour,
				hairColour: character.hairColour,
				eyeColour: character.eyeColour,
				skinLayers: character.skinLayers,
			};
			const size = lowPreset() ? 64 : 128;
			const key = `${size}:${JSON.stringify(look)}`;
			if (key === portraitKey) return;
			portraitKey = key;
			void import("../render/portrait")
				.then(({ renderPortrait }) => renderPortrait(look, size))
				.then((url) => {
					if (portraitKey !== key) return;
					portrait = url;
					changed();
				});
		},
		/** The company tile of the character: one member for now. */
		member(
			name: string,
			gait: Stance,
			selected: boolean,
			body: { worst: number; part: string; wound?: string },
		): RosterMember {
			return {
				id: "0",
				name,
				portrait,
				condition: body.worst,
				worstPart: body.part,
				gait,
				wounded: body.wound !== undefined,
				selected,
			};
		},
		condition() {
			// Needs and wounds move on the scale of game minutes: read them a few times a second, not every frame.
			const now = performance.now();
			if (cached && now - cachedAt < 250) return cached;
			const { formatMessage } = translator();
			const status = fieldCharacter.status();
			const worst = status.health.reduce((low, part) =>
				part.value < low.value ? part : low,
			);
			const needs = Object.fromEntries(
				status.needs.map(({ need, value }) => [need, value]),
			) as { hunger: number; fatigue: number; morale: number };
			cachedAt = now;
			const loyal = fieldCharacter.loyalty();
			cached = {
				exposure: fieldCharacter.exposure(),
				needs,
				...(loyal === undefined ? {} : { loyalty: Math.round(loyal) }),
				mind: mindState(needs.morale),
				worst: Math.round(worst.value),
				part: formatMessage(partLabels[worst.part]),
				wound:
					worst.value < 50
						? formatMessage("sheetWoundTag", {
								part: formatMessage(partLabels[worst.part]),
								value: Math.round(worst.value),
							})
						: undefined,
			};
			return cached;
		},
	};
}

/** The renderer the character sheet draws its figure with, loaded when the sheet first opens. */
export function sheetRenderer(still: boolean) {
	return {
		create: async (stage: HTMLCanvasElement) =>
			(await import("../render/model-preview")).modelPreview(stage),
		still,
	};
}
