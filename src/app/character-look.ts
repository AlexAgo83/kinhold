import type { Character } from "../ui/character-creator";

/** The creator's character as the look the renderer draws (base body 0 woman, 1 man). */
export function characterLook(character: Character) {
	return {
		figure: character.body === "woman" ? 0 : 1,
		look: {
			proportions: character.proportions,
			worn: new Set(character.worn),
			head: character.head,
			hair: character.hair,
			beard: character.beard,
			face: character.face,
			skinColour: character.skinColour,
			hairColour: character.hairColour,
			eyeColour: character.eyeColour,
			skinLayers: character.skinLayers,
			idle: character.idle ?? "Idle",
		},
	};
}
