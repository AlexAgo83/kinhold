// Measures the height step across the border of Thistlewake's baked square: for nine positions on
// each side it reads the real baked edge sample and the generated sample on the other side of the
// border, and prints the difference with the CHECK prefix. It also times the tiles it generates.
// Run it on a worker host, never on a developer workstation:
//   node tools/bench-world-border.mjs [--seed 7]
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { readBakedMix } from "./baked-ground.mjs";

const argument = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`);
	return at >= 0 ? process.argv[at + 1] : fallback;
};
const SEED = Number(argument("seed", "7"));
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const directory = join(root, "assets", "region", "thistlewake");
const region = JSON.parse(readFileSync(join(directory, "region.json"), "utf8"));
const cells = region.cells;
const grid = cells + 1;
const tileSize = cells * region.cell;
const first = -2;
const last = 3;
const edge = tileSize * (last + 1); // 4096
const origin = tileSize * first; // -2048
/** The metres a stored height covers in a generated tile: the generator's own range. */
const generatedRange = { min: -160, max: 1400 };

const line = (text) => console.log(`CHECK ${text}`);
const bakedMetres = (value) =>
	region.min + (value * (region.max - region.min)) / 65535;
const generatedMetres = (value) =>
	generatedRange.min +
	(value * (generatedRange.max - generatedRange.min)) / 65535;

const bakedTiles = new Map();
function baked(x, z) {
	const key = `${x}:${z}`;
	let known = bakedTiles.get(key);
	if (!known) {
		const bytes = readFileSync(join(directory, `tile-${x}-${z}.bin`));
		known = new Uint16Array(
			bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
		);
		bakedTiles.set(key, known);
	}
	return known;
}

/** The baked height in metres at a point of the border (x or y equal to origin or edge). */
function bakedAt(x, y) {
	const column = Math.min(Math.max(Math.floor(x / tileSize), first), last);
	const row = Math.min(Math.max(Math.floor(y / tileSize), first), last);
	const col = Math.round((x - column * tileSize) / region.cell);
	const rw = Math.round((y - row * tileSize) / region.cell);
	return bakedMetres(baked(column, row)[rw * grid + col]);
}

const mixTiles = new Map();
function bakedMix(x, z) {
	const key = `${x}:${z}`;
	let known = mixTiles.get(key);
	if (!known) {
		known = readBakedMix(directory, x, z);
		mixTiles.set(key, known);
	}
	return known;
}
/** The baked ground blend (red, green, blue weights as 0 to 255) at a border point. */
function bakedMixAt(x, y) {
	const column = Math.min(Math.max(Math.floor(x / tileSize), first), last);
	const row = Math.min(Math.max(Math.floor(y / tileSize), first), last);
	const col = Math.round((x - column * tileSize) / region.cell);
	const rw = Math.round((y - row * tileSize) / region.cell);
	const mix = bakedMix(column, row);
	const at = (rw * mix.width + col) * mix.channels;
	return [mix.data[at], mix.data[at + 1], mix.data[at + 2]];
}

const server = await createServer({
	root,
	logLevel: "error",
	server: { middlewareMode: true },
	appType: "custom",
});
const { generateTile } = await server.ssrLoadModule(
	"/src/sim/world/tile-field.ts",
);

const generatedTiles = new Map();
let generating = 0;
let generated = 0;

const along = Array.from({ length: 9 }, (_, k) => origin + k * 768);
// For each side: the point on the border, then the generated point just outside it. The generated
// tile that owns the border point itself is the one on the outer side, so the border sample is
// read from it (its column or row 0 or 512).
const sides = [
	["east", (s) => [edge, s], (s) => [edge, s]],
	["west", (s) => [origin, s], (s) => [origin - 1e-6, s]],
	["north", (s) => [s, edge], (s) => [s, edge]],
	["south", (s) => [s, origin], (s) => [s, origin - 1e-6]],
];
let worst = 0;
let worstMix = 0;
for (const [name, borderPoint, outsidePoint] of sides) {
	let worstSide = 0;
	for (const s of along) {
		const [bx, by] = borderPoint(s);
		const [gx, gy] = outsidePoint(s);
		const bakedHeight = bakedAt(bx, by);
		// Position of the generated border sample inside its tile: exactly on the border.
		const tx = Math.floor(gx / tileSize);
		const ty = Math.floor(gy / tileSize);
		const key = `${tx}:${ty}`;
		let tile = generatedTiles.get(key);
		if (!tile) {
			const start = performance.now();
			tile = generateTile(SEED, tx, ty);
			generating += performance.now() - start;
			generated++;
			generatedTiles.set(key, tile);
		}
		const col = Math.round((bx - tx * tileSize) / region.cell);
		const row = Math.round((by - ty * tileSize) / region.cell);
		const generatedHeight = generatedMetres(tile.heights[row * grid + col]);
		const step = generatedHeight - bakedHeight;
		const generatedMix = [0, 1, 2].map(
			(k) => tile.pixels[(row * grid + col) * 4 + k],
		);
		const bakedMixed = bakedMixAt(bx, by);
		// The renderer reads only the green (earth) and blue (rock or pebbles) weights of a blend.
		const mixStep = Math.max(
			...generatedMix.slice(1).map((v, k) => Math.abs(v - bakedMixed[k + 1])),
		);
		worstMix = Math.max(worstMix, mixStep);
		line(
			`border ${name} at ${s} m ground mix baked ${bakedMixed.join("/")} generated ${generatedMix.join("/")} step ${mixStep}`,
		);
		worstSide = Math.max(worstSide, Math.abs(step));
		line(
			`border ${name} at ${s} m baked ${bakedHeight.toFixed(1)} generated ${generatedHeight.toFixed(1)} step ${step.toFixed(1)}`,
		);
	}
	line(`border ${name} worst step ${worstSide.toFixed(1)} m`);
	worst = Math.max(worst, worstSide);
}
line(`border worst step ${worst.toFixed(1)} m (seed ${SEED})`);
line(`border worst ground mix step ${worstMix} of 255`);
line(
	`border ${generated} tiles in ${generating.toFixed(0)} ms, ${(generating / generated).toFixed(0)} ms per tile`,
);
// The river: where the pebbles (blue) weight peaks on rows beyond the south and the north borders,
// and the heading that gives. The baked river leaves in the direction the region data records.
const generatedTile = (tx, ty) => {
	const key = `${tx}:${ty}`;
	let known = generatedTiles.get(key);
	if (!known) {
		known = generateTile(SEED, tx, ty);
		generatedTiles.set(key, known);
	}
	return known;
};
function riverPeak(tile, tx, row) {
	let best = -1;
	let column = 0;
	for (let c = 0; c < grid; c++) {
		const blue = tile.pixels[(row * grid + c) * 4 + 2];
		if (blue > best) {
			best = blue;
			column = c;
		}
	}
	return { x: tx * tileSize + column * region.cell, blue: best };
}
const rivers = [
	// name, tile, rows beyond the border at the given distances, baked exit
	["south", 0, -3, (d) => cells - d / region.cell, region.river[0]],
	[
		"north",
		1,
		4,
		(d) => d / region.cell,
		region.river[region.river.length - 1],
	],
];
for (const [name, tx, ty, rowOf, exit] of rivers) {
	const tile = generatedTile(tx, ty);
	const peaks = [0, 100, 200, 400, 600].map((d) => [
		d,
		riverPeak(tile, tx, rowOf(d)),
	]);
	for (const [d, peak] of peaks)
		line(
			`river ${name} ${d} m beyond the border: pebbles peak ${peak.blue} at x ${peak.x} (the baked river leaves at x ${exit[0]})`,
		);
	const [, near] = peaks[1];
	const [, far] = peaks[3];
	const turn = (Math.atan((far.x - near.x) / 300) * 180) / Math.PI;
	line(
		`river ${name} generated heading between 100 and 400 m: ${turn.toFixed(1)} degrees off the border normal (positive: east as it leaves)`,
	);
}
// The baked heading over its last 64 m inside the square, measured the same way: metres east per
// metre outwards, as an angle (positive: the river drifts east as it leaves the square).
const river = region.river;
const outwards = (inner, outer) =>
	(Math.atan((outer[0] - inner[0]) / Math.abs(outer[1] - inner[1])) * 180) /
	Math.PI;
line(
	`river baked heading over 64 m: south ${outwards(river[8], river[0]).toFixed(1)} degrees, north ${outwards(river[river.length - 9], river[river.length - 1]).toFixed(1)} degrees off the border normal`,
);

// Roads and the tributary: the earth (green) and pebbles (blue) weights where the plan's lines cross
// the border, baked against generated, and how far out the generated line fades into the baked ground.
const crossings = [
	["Long Road east", edge, -1078],
	["Wanderhills trail east", edge, -781],
	["North track", 527, edge],
	["South track", 1063, origin],
	["tributary", edge, 1496.5],
];
for (const [name, x, y] of crossings) {
	const [bakedGreen, bakedBlue] = bakedMixAt(x, y).slice(1);
	const outsideX = x === edge;
	const outsideY = y === edge || y === origin;
	const tx = Math.floor((outsideX ? x : x) / tileSize);
	const ty = Math.floor(
		outsideY ? (y === origin ? y - 1 : y) / tileSize : y / tileSize,
	);
	const tile = generatedTile(tx, ty);
	const col = Math.round((x - tx * tileSize) / region.cell);
	const row = Math.round((y - ty * tileSize) / region.cell);
	const at = (r, c) => {
		const i = (r * grid + c) * 4;
		return `${tile.pixels[i + 1]}/${tile.pixels[i + 2]}`;
	};
	line(
		`crossing ${name} at the border: baked earth/pebbles ${bakedGreen}/${bakedBlue}, generated ${at(row, col)}`,
	);
}
// The Long Road east of the baked square, outwards along its row.
{
	const tile = generatedTile(4, -2);
	const row = Math.round((-1078 - -2 * tileSize) / region.cell);
	const out = [0, 50, 100, 200, 400, 700].map((d) => {
		const i = (row * grid + d / region.cell) * 4;
		return `${d} m: ${tile.pixels[i + 1]}/${tile.pixels[i + 2]}`;
	});
	line(
		`Long Road east, earth/pebbles outwards from the border: ${out.join(", ")}`,
	);
}
await server.close();
