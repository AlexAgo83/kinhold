import { expect, test } from "vitest";
import { createTranslator } from "./format-message";

test("selects a supported browser language and formats named parameters", () => {
	const translator = createTranslator(["de-DE", "fr-CA"]);
	expect(translator.locale).toBe("fr");
	expect(translator.formatMessage("scene")).toBe("Scène de Kinfall");
	expect(translator.formatMessage("version", { version: "0.1.0" })).toBe(
		"Version 0.1.0",
	);
	expect(createTranslator(["de-DE"]).locale).toBe("en");
});

test("uses Fluent for French number, gender and article agreement", () => {
	const { formatMessage } = createTranslator(["fr"]);
	const raid = {
		food: 1,
		eaten: 0,
		needed: 0,
		wolves: 1,
		stock: 1,
		hunger: 70,
		distance: 2,
		site: "village",
		hours: 1,
		threat: "",
		patient: "",
		helper: "",
	};
	expect(formatMessage("ferryCause_packAttack", raid)).toMatch(
		/^1 loup a suivi /,
	);
	expect(
		formatMessage("ferryCause_packAttack", { ...raid, wolves: 3 }),
	).toMatch(/^3 loups ont suivi /);
	expect(formatMessage("ferryCause_raidWarning", raid)).toContain(
		"1 ration au hameau",
	);
	expect(
		formatMessage("ferryCause_raidDefended", { ...raid, site: "toll" }),
	).toContain("du poste de péage");
	expect(
		formatMessage("squadCause_sawAllyFall", {
			other: "Ilse",
			subject: "",
			otherGender: "feminine",
			otherKey: "ilse",
		}),
	).toBe("Ilse est tombée pendant le combat.");
	expect(
		formatMessage("squadMemory_abandonedMe_dry", {
			other: "Ilse",
			subject: "",
			otherGender: "feminine",
			otherKey: "ilse",
		}),
	).toContain("d’Ilse.");
});
