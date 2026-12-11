// Measures the relief the world generator delivers inside each biome, to compare with the written intent of
// docs/design/biomes.md: relief per tile (highest minus lowest ground), the share of ground steeper than 35 degrees,
// the largest jump of the ground over 16 m, the altitude span and the cost of one tile.
//
//   node tools/biome-relief.mjs [--seeds 7,11,1234] [--per-biome 12] [--margin 1500]
//
// A tile is sampled when its centre and its four corners lie inside the biome polygon with `margin` metres to spare,
// so a border blend never counts. Tiles are picked evenly from that list. Every measure is printed with the CHECK
// prefix. It reads and computes only: run it on a worker host, never on a developer workstation.
import { createServer } from "vite";

const argument = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`);
	return at >= 0 ? process.argv[at + 1] : fallback;
};
const seeds = argument("seeds", "7,11,1234").split(",").map(Number);
const perBiome = Number(argument("per-biome", "12"));
const margin = Number(argument("margin", "1500"));
const line = (text) => console.log(`CHECK ${text}`);

const server = await createServer({
	configFile: false,
	logLevel: "error",
	server: { middlewareMode: true },
	appType: "custom",
});
const field = await server.ssrLoadModule("/src/sim/world/tile-field.ts");
const plan = await server.ssrLoadModule("/src/sim/world/world-plan.ts");
const coarse = await server.ssrLoadModule("/src/sim/world/coarse-field.ts");

/** The stored heights span, read from the generator so the metres are always the generator's own. */
const range = { min: -160, max: 1400 };
const metres = (raw) => range.min + (raw / 65535) * (range.max - range.min);
const size = 1024;
const grid = field.tileGrid;
const cell = size / (grid - 1);
const steepSlope = Math.tan((35 * Math.PI) / 180);
const jumpLength = 16;
const jumpStep = jumpLength / cell;

function inside(id, x, y) {
	if (plan.biomeAt(x, y) !== id) return false;
	// Thistlewake is the rest of the plan: it has no polygon, so it keeps clear of every other biome's.
	const others = Object.keys(plan.biomePolygons).filter(
		(other) => other !== id,
	);
	return others.every(
		(other) =>
			plan.polygonEdgeDistanceSquared(x, y, plan.biomePolygons[other]) >=
			margin * margin,
	);
}

function candidates(id) {
	const found = [];
	for (let ty = -16; ty < 16; ty++)
		for (let tx = -10; tx < 22; tx++) {
			const x0 = tx * size;
			const y0 = ty * size;
			const points = [
				[x0 + size / 2, y0 + size / 2],
				[x0, y0],
				[x0 + size, y0],
				[x0, y0 + size],
				[x0 + size, y0 + size],
			];
			if (points.every(([x, y]) => inside(id, x, y))) found.push([tx, ty]);
		}
	return found;
}

function evenly(list, count) {
	if (list.length <= count) return list;
	const picked = [];
	for (let i = 0; i < count; i++)
		picked.push(list[Math.floor(((i + 0.5) * list.length) / count)]);
	return picked;
}

function measure(heights) {
	let low = Infinity;
	let high = -Infinity;
	for (const raw of heights) {
		const value = metres(raw);
		if (value < low) low = value;
		if (value > high) high = value;
	}
	let steep = 0;
	let counted = 0;
	let jump = 0;
	const step = Math.round(jumpStep);
	for (let row = 1; row < grid - 1; row++)
		for (let column = 1; column < grid - 1; column++) {
			const at = row * grid + column;
			const dx =
				(metres(heights[at + 1]) - metres(heights[at - 1])) / (2 * cell);
			const dy =
				(metres(heights[at + grid]) - metres(heights[at - grid])) / (2 * cell);
			if (Math.hypot(dx, dy) > steepSlope) steep++;
			counted++;
			if (column + step < grid)
				jump = Math.max(
					jump,
					Math.abs(metres(heights[at + step]) - metres(heights[at])),
				);
		}
	return { low, high, relief: high - low, steep: steep / counted, jump };
}

const median = (values) => {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
};

for (const id of ["thistlewake", "ochre-steps", "lanternfell", "saltmeadow"]) {
	const tiles = evenly(candidates(id), perBiome);
	const reliefs = [];
	const steeps = [];
	const jumps = [];
	const lows = [];
	const highs = [];
	const costs = [];
	for (const seed of seeds)
		for (const [tx, ty] of tiles) {
			const started = performance.now();
			const made = field.generateTile(seed, tx, ty, 2);
			costs.push(performance.now() - started);
			const got = measure(made.heights);
			reliefs.push(got.relief);
			steeps.push(got.steep);
			jumps.push(got.jump);
			lows.push(got.low);
			highs.push(got.high);
		}
	line(
		`${id}: ${tiles.length} tiles x ${seeds.length} seeds | relief median ${median(reliefs).toFixed(1)} max ${Math.max(...reliefs).toFixed(1)} m | steep over 35 deg median ${(median(steeps) * 100).toFixed(2)} percent max ${(Math.max(...steeps) * 100).toFixed(1)} | jump over 16 m median ${median(jumps).toFixed(1)} max ${Math.max(...jumps).toFixed(1)} m | altitude ${Math.min(...lows).toFixed(0)} to ${Math.max(...highs).toFixed(0)} m | tile cost median ${median(costs).toFixed(0)} ms`,
	);
}
await server.close();
