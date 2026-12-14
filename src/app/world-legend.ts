// The biome names and the legend of the World tab.
import { biomeOf } from "../sim/world/biome-layout";
import { islandLand } from "../sim/world/island";
import { type BiomeId, biomeIds } from "../sim/world/world-plan";
import type { PlainMessage } from "../ui/catalogs/format-message";
import { element } from "../ui/dom";
import { biomeColours } from "./world-field";

/** Whether a point of the seed's island is mostly sea (under half land). */
export const atSea = (seed: number, x: number, y: number) =>
	islandLand(seed, x, y) < 0.5;

/** The biome that weighs most at a point of the seed's ring (biome-layout.ts, M-2246), for the labels of the map. */
export const seededBiome = biomeOf;

export const biomeLabels: Record<BiomeId, PlainMessage> = {
	lanternfell: "worldBiomeLanternfell",
	saltmeadow: "worldBiomeSaltmeadow",
	"ochre-steps": "worldBiomeOchreSteps",
	thistlewake: "worldBiomeThistlewake",
};

/** The four biome colours with their names. */
export function biomeLegend(msg: (key: PlainMessage) => string) {
	const list = element("ul", "kf-world__legend");
	for (const id of biomeIds) {
		const [red, green, blue] = biomeColours[id].day;
		const item = element("li", "", msg(biomeLabels[id]));
		const swatch = element("span", "kf-world__swatch");
		swatch.style.background = `rgb(${red}, ${green}, ${blue})`;
		item.prepend(swatch);
		list.append(item);
	}
	return list;
}
