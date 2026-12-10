import { type ModelId, objectModels } from "../render/model-manifest";
import type { LootMarker } from "../ui/loot-hud";

const models: Partial<Record<LootMarker["kind"], ModelId>> = {
	chest: "object-chest",
	bag: "object-bag",
	bush: "object-berry-bush",
	herbs: "object-herb-patch",
};

/** The model a selected object is drawn with on its card; loose garments and meat lie as a crate. A body has none. */
export function lootModel({ kind, item }: Pick<LootMarker, "kind" | "item">) {
	if (kind !== "item") return models[kind];
	const model = objectModels.find(
		({ build }) => "item" in build && build.item === item,
	);
	return model?.id ?? "object-crate";
}

/** The object card's still picture, loaded with the renderer when first asked for. */
export function lootPicture(marker: LootMarker) {
	const id = lootModel(marker);
	const clock = window.kinfallTestClock;
	// A browser test that drives the clock draws pictures only when it asks to: each costs a second engine.
	if (
		!id ||
		(import.meta.env.MODE === "browser-test" &&
			clock &&
			clock.portraits !== true)
	)
		return undefined;
	return import("../render/portrait").then(({ renderObject }) =>
		renderObject(id),
	);
}
