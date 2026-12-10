import { expect, test } from "vitest";
import { lootModel } from "./loot-picture";

test("draws each selected object with its own model, a crate for meat and garments, and none for a body", () => {
	expect(lootModel({ kind: "chest" })).toBe("object-chest");
	expect(lootModel({ kind: "herbs" })).toBe("object-herb-patch");
	expect(lootModel({ kind: "item", item: "sword" })).toBe("object-sword");
	expect(lootModel({ kind: "item", item: "cookedMeat" })).toBe("object-crate");
	expect(lootModel({ kind: "carcass" })).toBeUndefined();
});
