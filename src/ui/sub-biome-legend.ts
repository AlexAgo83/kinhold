// The twelve sub-biomes on the world map (docs/design/sub-biomes-map.md): their tint and their legend names.
import type { PlainMessage } from "./catalogs/format-message";

export const subBiomeIds = [
	"snow",
	"scree",
	"bog",
	"dark",
	"badlands",
	"mesa",
	"oasis",
	"dune",
	"reed",
	"creek",
	"flood",
	"birch",
] as const;
export type SubBiomeId = (typeof subBiomeIds)[number];

/** The tint each sub-biome lays over the biome colour on the map, and the catalog key of its name. */
export const subBiomeLegend: Record<
	SubBiomeId,
	{ ink: readonly [number, number, number]; label: PlainMessage }
> = {
	snow: { ink: [250, 250, 255], label: "worldSubSnow" },
	scree: { ink: [120, 118, 130], label: "worldSubScree" },
	bog: { ink: [70, 110, 110], label: "worldSubBog" },
	dark: { ink: [28, 52, 44], label: "worldSubDark" },
	badlands: { ink: [168, 72, 40], label: "worldSubBadlands" },
	mesa: { ink: [210, 150, 90], label: "worldSubMesa" },
	oasis: { ink: [40, 150, 110], label: "worldSubOasis" },
	dune: { ink: [244, 226, 160], label: "worldSubDune" },
	reed: { ink: [150, 160, 70], label: "worldSubReed" },
	creek: { ink: [90, 170, 190], label: "worldSubCreek" },
	flood: { ink: [60, 150, 90], label: "worldSubFlood" },
	birch: { ink: [200, 215, 150], label: "worldSubBirch" },
};
