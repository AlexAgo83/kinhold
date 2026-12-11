// Extracts the border of Thistlewake's baked square from the real baked tiles and writes it as a
// small TypeScript data module the world generator reads (src/sim cannot read files).
//
//   node tools/bake-border.mjs          write src/sim/world/baked-border-data.ts
//   node tools/bake-border.mjs --check  fail when the committed module differs from the tiles
//
// The border is one row or column of heights per side of the baked square, at the baked 2 m
// spacing, kept in the baked tiles' own uint16 encoding, the same row or column of the ground blend
// (the green earth weight and the blue pebbles weight, which are the two the renderer reads), and
// the two points where the baked river crosses the border with the direction it leaves in. The four
// corner samples are shared by two sides and must agree; the script refuses to write if they do not.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readBakedMix } from "./baked-ground.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const directory = join(root, "assets", "region", "thistlewake");
const output = join(root, "src", "sim", "world", "baked-border-data.ts");

const region = JSON.parse(readFileSync(join(directory, "region.json"), "utf8"));
const cells = region.cells;
const grid = cells + 1;
const tileSize = cells * region.cell;
const xs = region.tiles.map(([x]) => x);
const zs = region.tiles.map(([, z]) => z);
const first = Math.min(...xs);
const last = Math.max(...xs);
if (Math.min(...zs) !== first || Math.max(...zs) !== last)
	throw new Error("The baked square is expected to be a square of tiles");

const tiles = new Map();
function tile(x, z) {
	const key = `${x}:${z}`;
	let known = tiles.get(key);
	if (!known) {
		const bytes = readFileSync(join(directory, `tile-${x}-${z}.bin`));
		if (bytes.length !== grid * grid * 2)
			throw new Error(`Tile ${key} has an unexpected size`);
		known = new Uint16Array(
			bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
		);
		tiles.set(key, known);
	}
	return known;
}

const mixes = new Map();
function mix(x, z) {
	const key = `${x}:${z}`;
	let known = mixes.get(key);
	if (!known) {
		known = readBakedMix(directory, x, z);
		if (known.width !== grid)
			throw new Error(`The ground blend of tile ${key} has an unexpected size`);
		mixes.set(key, known);
	}
	return known;
}
/** The earth (green) and pebbles (blue) weights of a ground blend pixel, as two bytes. */
const pixel = (map, index) => [
	map.data[index * map.channels + 1],
	map.data[index * map.channels + 2],
];

/** `read(tileIndex, step)` gives the sample `step` (0 to cells) of the tile `tileIndex` along a side. */
function side(read, width = 1, Kind = Uint16Array) {
	const count = last - first + 1;
	const out = new Kind((count * cells + 1) * width);
	for (let index = 0; index < count; index++)
		for (let step = 0; step <= cells; step++) {
			const value = read(first + index, step);
			for (let k = 0; k < width; k++)
				out[(index * cells + step) * width + k] =
					width === 1 ? value : value[k];
		}
	return out;
}

// Along y at the west and east sides, along x at the south and north sides; row 0 of a tile is its
// south edge and column 0 its west edge, as the renderer reads them.
const west = side((z, step) => tile(first, z)[step * grid]);
const east = side((z, step) => tile(last, z)[step * grid + cells]);
const south = side((x, step) => tile(x, first)[step]);
const north = side((x, step) => tile(x, last)[cells * grid + step]);

const westMix = side(
	(z, step) => pixel(mix(first, z), step * grid),
	2,
	Uint8Array,
);
const eastMix = side(
	(z, step) => pixel(mix(last, z), step * grid + cells),
	2,
	Uint8Array,
);
const southMix = side((x, step) => pixel(mix(x, first), step), 2, Uint8Array);
const northMix = side(
	(x, step) => pixel(mix(x, last), cells * grid + step),
	2,
	Uint8Array,
);

const end = west.length - 1;
const corners = [
	[west[0], south[0], "south-west"],
	[east[0], south[end], "south-east"],
	[west[end], north[0], "north-west"],
	[east[end], north[end], "north-east"],
];
for (const [a, b, name] of corners)
	if (a !== b)
		throw new Error(`The ${name} corner differs between its two sides`);

// The baked river is a list of [x, y, height] points from the south border to the north border, one
// every 8 m along y. Where it crosses a border, the generated river must start on that point and
// leave in the same direction, so the two meet without a kink: the direction is measured over 64 m.
const river = region.river;
const exitOf = (inside, outside) => {
	const dx = outside[0] - inside[0];
	const dy = outside[1] - inside[1];
	const length = Math.sqrt(dx * dx + dy * dy);
	return {
		x: outside[0],
		y: outside[1],
		dx: Math.round((dx / length) * 10000) / 10000,
		dy: Math.round((dy / length) * 10000) / 10000,
	};
};
const reach = 8;
const riverExits = [
	exitOf(river[reach], river[0]),
	exitOf(river[river.length - 1 - reach], river[river.length - 1]),
];
if (
	riverExits[0].y !== first * tileSize ||
	riverExits[1].y !== (last + 1) * tileSize
)
	throw new Error(
		"The baked river is expected to cross the south and north borders",
	);

function base64(values) {
	return Buffer.from(
		values.buffer,
		values.byteOffset,
		values.byteLength,
	).toString("base64");
}

const source = `// Generated by tools/bake-border.mjs from the baked tiles of assets/region/thistlewake: do not edit.
// One row or column of heights per side of the baked square (x and y from ${first * tileSize} to ${(last + 1) * tileSize}),
// ${cells / 1} samples per tile at ${region.cell} m, little-endian uint16 in the baked tiles' own encoding.
// biome-ignore format: generated data on single lines
export const bakedBorderData = {
	/** The baked square, in metres on both axes. */
	min: ${first * tileSize},
	max: ${(last + 1) * tileSize},
	/** Metres between two samples. */
	spacing: ${region.cell},
	/** The metres a stored height covers: the region's own range. */
	range: { min: ${region.min}, max: ${region.max} },
	/** Along y, at x = min. */
	west: "${base64(west)}",
	/** Along y, at x = max. */
	east: "${base64(east)}",
	/** Along x, at y = min. */
	south: "${base64(south)}",
	/** Along x, at y = max. */
	north: "${base64(north)}",
	/** The ground blend along each side: two bytes per sample, the green (earth) then the blue (pebbles) weight. */
	mix: {
		west: "${base64(westMix)}",
		east: "${base64(eastMix)}",
		south: "${base64(southMix)}",
		north: "${base64(northMix)}",
	},
	/** Where the baked river crosses the south and the north border, and the unit direction it leaves in (outwards). */
	riverExits: ${JSON.stringify(riverExits)},
};
`;

if (process.argv.includes("--check")) {
	let current = "";
	try {
		current = readFileSync(output, "utf8");
	} catch {
		// A missing module counts as different.
	}
	if (current !== source) {
		console.error(
			`${output} differs from the baked tiles: run node tools/bake-border.mjs`,
		);
		process.exit(1);
	}
	console.log("The baked border module matches the baked tiles.");
} else {
	writeFileSync(output, source);
	console.log(
		`Wrote ${output}: ${west.length} samples per side, ${source.length} bytes.`,
	);
}
