// Compares the planting of the generated start area with the baked square's, kind by kind (grass, flowers, weeds, ferns,
// shrubs, rocks, wood, trees). Both use the same plant rules (src/render/ford-plants.ts): each plant is at home in
// proportion to the meadow share of the ground mix, its clumps and the river banks, and none grows within the water
// clearance of the river. The baked side reads the mix maps of assets/region/thistlewake and the baked river; the
// generated side reads the generated tiles and the start river of each seed. Printed per hectare (a 100 m square), with
// the patchiness of each kind (spread of its count between the 100 m squares, over its mean). Every line has the
// CHECK prefix.
//
//   node tools/flora-density.mjs [--seeds 7,11,1234] [--tiles 0:0,1:0,0:1,1:1] [--tolerance 0.25]
//
// It reads and computes only: run it on a worker host, never on a developer workstation. The exit code is 1 when a kind
// of a seed is outside the tolerance of the baked density.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { readBakedMix } from "./baked-ground.mjs";
import {
	bakedDirectory,
	bakedPresent,
	readReference,
	saveReference,
} from "./baked-reference.mjs";

const option = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`);
	return at >= 0 ? process.argv[at + 1] : fallback;
};
const seeds = option("seeds", "7,11,1234").split(",").map(Number);
const tiles = option("tiles", "0:0,1:0,0:1,1:1")
	.split(",")
	.map((pair) => pair.split(":").map(Number));
const tolerance = Number(option("tolerance", "0.25"));

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const directory = bakedDirectory;
// Without the baked square (deleted by M-2067) its planting comes from tools/reference.
const reference = bakedPresent ? undefined : readReference();
const region = bakedPresent
	? JSON.parse(readFileSync(join(directory, "region.json"), "utf8"))
	: reference.grid;
const tileSize = region.cells * region.cell;
/** Metres between the points read, and the side of the squares the patchiness is read over. */
const step = 4;
const block = 100;
/** What the region scene keeps clear of the river (region-tiles.ts `waterClearance`). */
const clearance = 6.5;

const server = await createServer({
	root,
	logLevel: "error",
	server: { middlewareMode: true, hmr: false },
	appType: "custom",
});
const { fordPlants } = await server.ssrLoadModule("/src/render/ford-plants.ts");
const { plantKind, isSpecies } = await server.ssrLoadModule(
	"/src/render/dressing-tries.ts",
);
const { riverDistance } = await server.ssrLoadModule(
	"/src/render/region-river.ts",
);
const { generateTile, startWaterAt } = await server.ssrLoadModule(
	"/src/sim/world/tile-field.ts",
);

/** Reads the mix of one tile as the region tiles do: [grass, earth, pebbles] from the earth and pebble channels. */
function mixReader(data, channels, width, originX, originZ, cell) {
	return (x, z) => {
		const column = Math.min(
			width - 1,
			Math.max(0, Math.round((x - originX) / cell)),
		);
		const row = Math.min(
			width - 1,
			Math.max(0, Math.round((z - originZ) / cell)),
		);
		const at = (row * width + column) * channels;
		const earth = data[at + 1] / 255;
		const rock = data[at + 2] / 255;
		return [(1 - earth) * (1 - rock), earth * (1 - rock), rock];
	};
}

/** Expected plants per hectare by kind, and the patchiness of each kind, over the tiles. */
function count(mixOf, river) {
	const perKind = new Map();
	const blocks = new Map();
	let points = 0;
	for (const [tx, tz] of tiles) {
		const mix = mixOf(tx, tz);
		const plants = fordPlants({ mix, river }).filter(
			(plant) => !isSpecies(plantKind(plant.id)),
		);
		for (let z = tz * tileSize + step / 2; z < (tz + 1) * tileSize; z += step)
			for (
				let x = tx * tileSize + step / 2;
				x < (tx + 1) * tileSize;
				x += step
			) {
				points++;
				if (river(x, z) < clearance) continue;
				const key = `${Math.floor(x / block)},${Math.floor(z / block)}`;
				for (const plant of plants) {
					const kind = plantKind(plant.id);
					const density = plant.ground ? plant.density * 0.125 : plant.density;
					const value = density * Math.max(0, plant.where(x, z));
					perKind.set(kind, (perKind.get(kind) ?? 0) + value);
					const byBlock = blocks.get(kind) ?? new Map();
					byBlock.set(key, (byBlock.get(key) ?? 0) + value);
					blocks.set(kind, byBlock);
				}
			}
	}
	const area = points * step * step;
	const out = new Map();
	for (const [kind, total] of perKind) {
		const values = [...blocks.get(kind).values()];
		const mean = values.reduce((a, b) => a + b, 0) / values.length;
		const spread = Math.sqrt(
			values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length,
		);
		out.set(kind, {
			perHectare: (total / area) * 10000,
			patchiness: mean > 0 ? spread / mean : 0,
		});
	}
	return out;
}

const baked = reference
	? new Map(Object.entries(reference.flora))
	: count(
			(tx, tz) => {
				const { data, channels, width } = readBakedMix(directory, tx, tz);
				return mixReader(
					data,
					channels,
					width,
					tx * tileSize,
					tz * tileSize,
					region.cell,
				);
			},
			(x, z) => riverDistance(region.river, x, z),
		);
if (process.argv.includes("--save-reference") && bakedPresent)
	saveReference("flora", Object.fromEntries(baked));
for (const [kind, { perHectare, patchiness }] of baked)
	console.log(
		`CHECK flora baked ${kind}: ${perHectare.toFixed(1)} per hectare, patchiness ${patchiness.toFixed(2)}`,
	);

let outside = 0;
for (const seed of seeds) {
	const generated = count(
		(tx, tz) => {
			const tile = generateTile(seed, tx, tz, step);
			const width = tileSize / step + 1;
			return mixReader(
				tile.pixels,
				4,
				width,
				tx * tileSize,
				tz * tileSize,
				step,
			);
		},
		(x, z) => startWaterAt(seed, x, z).distance,
	);
	for (const [kind, { perHectare, patchiness }] of generated) {
		const reference = baked.get(kind)?.perHectare ?? 0;
		const ratio = reference > 0 ? perHectare / reference : 1;
		const inside = Math.abs(ratio - 1) <= tolerance;
		if (!inside) outside++;
		console.log(
			`CHECK flora seed ${seed} ${kind}: ${perHectare.toFixed(1)} per hectare (${ratio.toFixed(2)} of baked), patchiness ${patchiness.toFixed(2)}${inside ? "" : " OUTSIDE"}`,
		);
	}
}
console.log(`CHECK flora kinds outside the band: ${outside}`);
await server.close();
process.exit(outside > 0 ? 1 : 0);
