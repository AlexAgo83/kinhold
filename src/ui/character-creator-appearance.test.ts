import { expect, test, vi } from "vitest";
import { eyeColours, hairColours, skinColours } from "./character-colours";
import type { Character } from "./character-creator";
import {
	proportionSliders,
	randomizeAppearance,
} from "./character-creator-families";

test.each([0, 0.999999])(
	"randomizes within the creator bounds at %s",
	(roll) => {
		const character: Character = {
			name: "Varn",
			body: "man",
			proportions: {
				build: 0,
				height: 1,
				shoulders: 1,
				legs: 1,
				arms: 1,
				head: 1,
			},
			worn: ["tunic"],
			head: "face-a",
			hair: "short",
			skinColour: "#e6c597",
			hairColour: "#5a4230",
		};
		const styles = {
			heads: ["face-a", "face-b", "face-c"],
			hairs: ["short", "long"],
			beards: ["full"],
		};
		const random = vi.spyOn(Math, "random").mockReturnValue(roll);
		try {
			for (let press = 0; press < 2; press++) {
				const before = structuredClone(character);
				randomizeAppearance(character, styles);
				expect(styles.heads).toContain(character.head);
				expect(styles.hairs).toContain(character.hair);
				expect([undefined, ...styles.beards]).toContain(character.beard);
				for (const key of ["head", "hair", "beard"] as const)
					expect(character[key]).not.toBe(before[key]);
				expect(skinColours).toContain(character.skinColour);
				expect(character.skinColour).not.toBe(before.skinColour);
				expect(hairColours).toContain(character.hairColour);
				expect(character.hairColour).not.toBe(before.hairColour);
				expect(eyeColours).toContain(character.eyeColour);
				expect(character.eyeColour).not.toBe(before.eyeColour);
				for (const [key, , min, max] of proportionSliders) {
					const value = character.proportions[key];
					expect(value).toBeGreaterThanOrEqual(min);
					expect(value).toBeLessThanOrEqual(max);
					expect(value).not.toBe(before.proportions[key]);
				}
			}
		} finally {
			random.mockRestore();
		}
	},
);
