import { expect, test } from "vitest";
import { itemGarments } from "../../content/field-inventory";
import en from "../ui/catalogs/en.json";
import fr from "../ui/catalogs/fr.json";

// The studio names every variant of a garment slot from the catalog (studio-equipment.ts asks for `garment_<piece>`):
// a worn piece without its name in both languages made the model viewer throw (M-2189).
test("every garment variant an item shows has a name in both languages", () => {
	for (const piece of Object.values(itemGarments)) {
		expect(Object.keys(en), `en ${piece}`).toContain(`garment_${piece}`);
		expect(Object.keys(fr), `fr ${piece}`).toContain(`garment_${piece}`);
	}
});
