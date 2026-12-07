import { expect, test } from "vitest";
import { studioModels } from "../render/model-manifest";
import english from "../ui/catalogs/en.json";
import french from "../ui/catalogs/fr.json";

test("every studio model has a title in English and French", () => {
	for (const { id } of studioModels) {
		expect(english).toHaveProperty(`model_${id}`);
		expect(french).toHaveProperty(`model_${id}`);
	}
});
