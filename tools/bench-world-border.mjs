// Measures the height step across the border of Thistlewake's baked square: for nine positions on
// each side it reads the real baked edge sample and the generated sample on the other side of the
// border, and prints the difference with the CHECK prefix. It also times the tiles it generates.
// Run it on a worker host, never on a developer workstation:
//   node tools/bench-world-border.mjs [--seed 7]
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";
import { createServer } from "vite";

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
const generatedRange = { min: -160, max: 400 };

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

/** Decodes an 8-bit, non-interlaced RGB or RGBA PNG (what the baked ground blend maps are). */
function decodePng(bytes) {
	let at = 8;
	let width = 0;
	let channels = 0;
	const parts = [];
	while (at < bytes.length) {
		const length = bytes.readUInt32BE(at);
		const type = bytes.toString("latin1", at + 4, at + 8);
		const body = bytes.subarray(at + 8, at + 8 + length);
		if (type === "IHDR") {
			width = body.readUInt32BE(0);
			channels = body[9] === 6 ? 4 : body[9] === 2 ? 3 : 0;
			if (body[8] !== 8 || channels === 0 || body[12] !== 0)
				throw new Error("Unsupported PNG");
		} else if (type === "IDAT") parts.push(body);
		at += length + 12;
	}
	const raw = inflateSync(Buffer.concat(parts));
	const stride = width * channels;
	const rows = raw.length / (stride + 1);
	const out = Buffer.alloc(rows * stride);
	for (let row = 0; row < rows; row++) {
		const filter = raw[row * (stride + 1)];
		for (let i = 0; i < stride; i++) {
			const value = raw[row * (stride + 1) + 1 + i];
			const left = i >= channels ? out[row * stride + i - channels] : 0;
			const up = row > 0 ? out[(row - 1) * stride + i] : 0;
			const upLeft =
				row > 0 && i >= channels ? out[(row - 1) * stride + i - channels] : 0;
			let predicted = 0;
			if (filter === 1) predicted = left;
			else if (filter === 2) predicted = up;
			else if (filter === 3) predicted = (left + up) >> 1;
			else if (filter === 4) {
				const p = left + up - upLeft;
				const pa = Math.abs(p - left);
				const pb = Math.abs(p - up);
				const pc = Math.abs(p - upLeft);
				predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
			}
			out[row * stride + i] = (value + predicted) & 255;
		}
	}
	return { width, channels, data: out };
}
const mixTiles = new Map();
function bakedMix(x, z) {
	const key = `${x}:${z}`;
	let known = mixTiles.get(key);
	if (!known) {
		known = decodePng(readFileSync(join(directory, `tile-${x}-${z}-mix.png`)));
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
await server.close();
