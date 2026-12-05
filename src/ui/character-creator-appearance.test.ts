import { expect, test, vi } from "vitest";
import type { Character } from "./character-creator";
import { randomizeAppearance } from "./character-creator-appearance";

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
			skin: 1,
			hairTone: 2,
		};
		const styles = {
			heads: ["face-a", "face-b", "face-c"],
			hairs: ["short", "long"],
			beards: ["full"],
		};
		const bounds = [
			["build", -1, 1],
			["height", 0.9, 1.1],
			["shoulders", 0.8, 1.25],
			["legs", 0.85, 1.15],
			["arms", 0.85, 1.15],
			["head", 0.85, 1.15],
		] as const;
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
				for (const key of ["skin", "hairTone"] as const) {
					expect([0, 1, 2, 3, 4, 5]).toContain(character[key]);
					expect(character[key]).not.toBe(before[key]);
				}
				for (const [key, min, max] of bounds) {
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
