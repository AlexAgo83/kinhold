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
