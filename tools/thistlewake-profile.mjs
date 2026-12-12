// Compares the generated ground of Thistlewake with the baked ground, tile by tile, on the measures that tell a plain from
// a hill country: relief per kilometre, mean slope, curvature at 2 m, relief inside 64 m blocks and the drainage cells of a
// D8 flow at 4 m. The baked tiles are read from assets/region/thistlewake with their own height range; the generated tiles
// come from the world generator, which has no baked data. Every measure is printed with the CHECK prefix.
//
//   node tools/thistlewake-profile.mjs [--seeds 7,11,1234] [--tiles 1:1,0:0,2:-1] [--tolerance 0.25] [--shade DIR]
//
// With --shade, every baked and generated tile is also written to DIR as a hillshade (light from the north-west, 4 m a
// pixel, 257 x 257 grey PGM), to compare the shapes side by side.
//
// It reads and computes only: run it on a worker host, never on a developer workstation. The exit code is 1 when a generated
// measure is outside the tolerance of the baked one, so the script can guard the profile.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";
import {
	bakedDirectory,
	bakedPresent,
	readReference,
	saveReference,
} from "./baked-reference.mjs";

const argument = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`);
	return at >= 0 ? process.argv[at + 1] : fallback;
};
const seeds = argument("seeds", "7,11,1234").split(",").map(Number);
const tiles = argument("tiles", "1:1,0:0,2:-1")
	.split(",")
	.map((pair) => pair.split(":").map(Number));
const tolerance = Number(argument("tolerance", "0.25"));
const shadeDir = argument("shade", "");
const save = process.argv.includes("--save-reference");
const line = (text) => console.log(`CHECK ${text}`);

const directory = bakedDirectory;
// Without the baked square (deleted by M-2067) its measures come from tools/reference.
const reference = bakedPresent ? undefined : readReference();
const region = bakedPresent
	? JSON.parse(readFileSync(join(directory, "region.json"), "utf8"))
	: reference.grid;
const grid = region.cells + 1;
const cell = region.cell;
const stored = {};
/** The generator stores heights from -160 m (0) to 1400 m (65535). */
const generatedFloor = -160;
const generatedSpan = 1560;

function bakedHeights(x, z) {
	const bytes = readFileSync(join(directory, `tile-${x}-${z}.bin`));
	const raw = new Uint16Array(
		bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
	);
	const out = new Float64Array(raw.length);
	for (let i = 0; i < raw.length; i++)
		out[i] = region.min + (raw[i] / 65535) * (region.max - region.min);
	return out;
}

function generatedHeights(heights) {
	const out = new Float64Array(heights.length);
	for (let i = 0; i < heights.length; i++)
		out[i] = generatedFloor + (heights[i] / 65535) * generatedSpan;
	return out;
}

/** The measures of one tile of `grid` x `grid` heights in metres at `cell` metres. */
function measure(z) {
	let low = Number.POSITIVE_INFINITY;
	let high = Number.NEGATIVE_INFINITY;
	for (const value of z) {
		if (value < low) low = value;
		if (value > high) high = value;
	}
	let slope = 0;
	let curvature = 0;
	let count = 0;
	for (let j = 1; j < grid - 1; j++) {
		for (let i = 1; i < grid - 1; i++) {
			const at = j * grid + i;
			const dx = (z[at + 1] - z[at - 1]) / (2 * cell);
			const dy = (z[at + grid] - z[at - grid]) / (2 * cell);
			slope += Math.hypot(dx, dy);
			curvature +=
				(Math.abs(z[at - 1] + z[at + 1] - 2 * z[at]) +
					Math.abs(z[at - grid] + z[at + grid] - 2 * z[at])) /
				2;
			count++;
		}
	}
	const block = 64 / cell;
	let blockRelief = 0;
	let blocks = 0;
	for (let j = 0; j + block < grid; j += block) {
		for (let i = 0; i + block < grid; i += block) {
			let bl = Number.POSITIVE_INFINITY;
			let bh = Number.NEGATIVE_INFINITY;
			for (let v = 0; v <= block; v++)
				for (let u = 0; u <= block; u++) {
					const value = z[(j + v) * grid + i + u];
					if (value < bl) bl = value;
					if (value > bh) bh = value;
				}
			blockRelief += bh - bl;
			blocks++;
		}
	}
	return {
		relief: high - low,
		slope: slope / count,
		curvature: curvature / count,
		block64: blockRelief / blocks,
		drainage: drainageCells(z),
	};
}

/** Cells of a D8 flow at 4 m whose accumulation reaches 100: pits are left as they are, the same for every source. */
function drainageCells(z) {
	const side = (grid - 1) / 2 + 1;
	const sub = new Float64Array(side * side);
	for (let j = 0; j < side; j++)
		for (let i = 0; i < side; i++) sub[j * side + i] = z[j * 2 * grid + i * 2];
	const order = Uint32Array.from({ length: side * side }, (_, i) => i).sort(
		(a, b) => sub[b] - sub[a],
	);
	const accumulation = new Float64Array(side * side).fill(1);
	for (const at of order) {
		const i = at % side;
		const j = (at - i) / side;
		let best = -1;
		let drop = 0;
		for (let v = -1; v <= 1; v++)
			for (let u = -1; u <= 1; u++) {
				if (!u && !v) continue;
				const ni = i + u;
				const nj = j + v;
				if (ni < 0 || nj < 0 || ni >= side || nj >= side) continue;
				const step =
					(sub[at] - sub[nj * side + ni]) / (u && v ? Math.SQRT2 : 1);
				if (step > drop) {
					drop = step;
					best = nj * side + ni;
				}
			}
		if (best >= 0) accumulation[best] += accumulation[at];
	}
	let cells = 0;
	for (const value of accumulation) if (value >= 100) cells++;
	return cells;
}

const server = await createServer({
	configFile: false,
	logLevel: "error",
	server: { middlewareMode: true },
	appType: "custom",
});
const { generateTile } = await server.ssrLoadModule(
	"/src/sim/world/tile-field.ts",
);

/** A hillshade of the tile at 4 m a pixel, written as a binary PGM, the same light and scale for every tile. */
function shade(z, name) {
	if (!shadeDir) return;
	const side = (grid - 1) / 2 + 1;
	const pixels = Buffer.alloc(side * side);
	for (let j = 0; j < side; j++)
		for (let i = 0; i < side; i++) {
			const at = Math.min(j * 2, grid - 2) * grid + Math.min(i * 2, grid - 2);
			const dx = (z[at + 1] - z[at]) / cell;
			const dy = (z[at + grid] - z[at]) / cell;
			// Light from the north-west and above: the dot product with the surface normal.
			const lit =
				(-dx * -0.5 + -dy * -0.5 + 0.7) / Math.sqrt(dx * dx + dy * dy + 1);
			pixels[j * side + i] = Math.max(0, Math.min(255, Math.round(lit * 255)));
		}
	writeFileSync(
		join(shadeDir, `${name}.pgm`),
		Buffer.concat([Buffer.from(`P5 ${side} ${side} 255\n`), pixels]),
	);
}

const median = (values) =>
	[...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const keys = ["relief", "slope", "curvature", "block64", "drainage"];
let failures = 0;
const timings = [];
const plainTimings = [];
/** Milliseconds summed over every tile, per stage of the generation (generateTile's `mark`). */
const stages = {};
// One untimed tile each way per seed first: the first calls pay the compilation and each seed's waterways,
// which would land on whichever run came first.
// The ravines are routed once per seed (start-drainage.ts), when the first profiled tile is built: that one-off
// cost is timed here, apart from the cost per tile.
const { ravineField } = await server.ssrLoadModule(
	"/src/sim/world/start-drainage.ts",
);
for (const seed of seeds) {
	const started = performance.now();
	ravineField(seed);
	line(
		`ravine routing, once per seed ${seed}: ${(performance.now() - started).toFixed(0)} ms`,
	);
	generateTile(seed, 1, 1, 2, { startProfile: true });
	generateTile(seed, 1, 1, 2);
}
for (const [x, z] of tiles) {
	let baked = reference?.profile[`${x}:${z}`];
	if (!baked) {
		const bakedZ = bakedHeights(x, z);
		shade(bakedZ, `baked-${x}_${z}`);
		baked = measure(bakedZ);
	}
	stored[`${x}:${z}`] = baked;
	line(
		`baked tile ${x},${z}: ${keys.map((key) => `${key} ${baked[key].toFixed(3)}`).join(", ")}`,
	);
	for (const seed of seeds) {
		const started = performance.now();
		let last = started;
		const mark = (stage) => {
			const now = performance.now();
			stages[stage] = (stages[stage] ?? 0) + now - last;
			last = now;
		};
		const made = generateTile(seed, x, z, 2, { startProfile: true, mark });
		// Two more runs each with and without the profile: one tile's cost is the median of three, so a
		// river tile can be read against the budget on its own.
		const own = [performance.now() - started];
		const plainOwn = [];
		for (let run = 0; run < 3; run++) {
			if (run > 0) {
				const again = performance.now();
				generateTile(seed, x, z, 2, { startProfile: true });
				own.push(performance.now() - again);
			}
			// The same tile without the profile, for what the profile itself costs.
			const plain = performance.now();
			generateTile(seed, x, z, 2);
			plainOwn.push(performance.now() - plain);
		}
		timings.push(median(own));
		plainTimings.push(median(plainOwn));
		const cost = `cost ${median(own).toFixed(0)} ms, ${median(plainOwn).toFixed(0)} ms without the profile`;
		const madeZ = generatedHeights(made.heights);
		shade(madeZ, `generated-${x}_${z}-seed-${seed}`);
		const got = measure(madeZ);
		const ratios = keys.map((key) => got[key] / baked[key]);
		const outside = keys.filter(
			(_key, at) => Math.abs(ratios[at] - 1) > tolerance,
		);
		failures += outside.length;
		line(
			`generated tile ${x},${z} seed ${seed}: ${keys.map((key, at) => `${key} ${got[key].toFixed(3)} (x${ratios[at].toFixed(2)})`).join(", ")}, ${cost}${outside.length ? `  OUT: ${outside.join(" ")}` : "  within tolerance"}`,
		);
	}
}
const mean = timings.reduce((sum, value) => sum + value, 0) / timings.length;
line(
	`generation cost per tile: mean ${mean.toFixed(0)} ms, median ${median(timings).toFixed(0)} ms, max ${Math.max(...timings).toFixed(0)} ms over ${timings.length} tiles`,
);
for (const [stage, total] of Object.entries(stages))
	line(
		`stage ${stage}: mean ${(total / timings.length).toFixed(0)} ms per tile`,
	);
line(
	`without the profile: mean ${(plainTimings.reduce((sum, value) => sum + value, 0) / plainTimings.length).toFixed(0)} ms, median ${median(plainTimings).toFixed(0)} ms per tile`,
);
if (save && bakedPresent) {
	saveReference("grid", { cells: region.cells, cell: region.cell });
	saveReference("profile", stored);
}
line(`${failures} measure(s) outside the ${tolerance * 100} percent tolerance`);
await server.close();
process.exit(failures ? 1 : 0);
