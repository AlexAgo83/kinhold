import { expect, test } from "vitest";
import { lootSelection } from "./loot-selection";

test("selects one loot at a time, keeps it while it stays and drops it once gone", () => {
	const changes: (string | undefined)[] = [];
	const selection = lootSelection((id) => changes.push(id));
	expect(selection.id).toBeUndefined();
	selection.select("chest");
	selection.select("chest");
	expect(selection.id).toBe("chest");
	selection.select("herbs");
	// An update that still lists it keeps the selection.
	selection.keep([{ id: "chest" }, { id: "herbs" }]);
	expect(selection.id).toBe("herbs");
	// Once the herbs leave the world, the selection clears.
	selection.keep([{ id: "chest" }]);
	expect(selection.id).toBeUndefined();
	selection.select("chest");
	selection.clear();
	selection.clear();
	expect(changes).toEqual(["chest", "herbs", undefined, "chest", undefined]);
});
