// Times the procedural world generator: one 513 x 513 tile and the coarse field, in Node and in a
// browser worker (Chromium, and WebKit or Firefox when their browsers are installed). Every figure
// is printed with the CHECK prefix, and the browser results are compared with the Node checksums so
// an engine difference shows. Run it on a worker host, never on a developer workstation:
//   node tools/bench-world-tile.mjs [--tiles 5] [--engines chromium,webkit,firefox]
import { existsSync } from "node:fs";
import { createServer } from "vite";

const argument = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`);
	return at >= 0 ? process.argv[at + 1] : fallback;
};
const tiles = Number(argument("tiles", "5"));
const engines = argument("engines", "chromium,webkit,firefox").split(",");
const SEED = 7;
const FIXED = { tx: 14, ty: -9 };
/** A tile on the Great river, one on the Long Road and one with no line near it. */
const WATER = { river: [2, 5], road: [8, -2], dry: [14, -9] };
const TILE = "/src/sim/world/tile-field.ts";
const COARSE = "/src/sim/world/coarse-field.ts";
const CHECKSUM = "/src/sim/world/checksum.ts";

const line = (text) => console.log(`CHECK ${text}`);
const median = (values) =>
	[...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const ms = (value) => Number(value.toFixed(1));

/** The measurement itself; it runs unchanged in Node and in a browser worker. */
async function measure(load) {
	const { generateTile } = await load(TILE);
	const { generateCoarseField } = await load(COARSE);
	const { checksum } = await load(CHECKSUM);
	const result = {};
	generateTile(SEED, 0, 0); // warm the engine, not counted
	const times = [];
	for (let index = 0; index < tiles; index++) {
		const start = performance.now();
		generateTile(SEED, index * 3 - 6, index * 2 - 4);
		times.push(performance.now() - start);
	}
	result.tileMedian = ms(median(times));
	result.tileMax = ms(Math.max(...times));
	let start = performance.now();
	const fixed = generateTile(SEED, FIXED.tx, FIXED.ty);
	result.tileFixed = ms(performance.now() - start);
	result.heightsChecksum = checksum(fixed.heights);
	result.pixelsChecksum = checksum(fixed.pixels);
	// Tiles with a river, with a road and with neither, to show what the waterways cost.
	for (const [name, at] of Object.entries(WATER)) {
		generateTile(SEED, at[0], at[1]);
		const times = [];
		let last;
		for (let index = 0; index < 3; index++) {
			start = performance.now();
			last = generateTile(SEED, at[0], at[1]);
			times.push(performance.now() - start);
		}
		result[`${name}Ms`] = ms(median(times));
		result[`${name}Sum`] = checksum(last.heights) + checksum(last.pixels);
	}
	start = performance.now();
	generateCoarseField(SEED, 4);
	result.coarseStride4 = ms(performance.now() - start);
	start = performance.now();
	const coarse = generateCoarseField(SEED, 1);
	result.coarseFull = ms(performance.now() - start);
	result.coarseChecksum = checksum(coarse.heights);
	return result;
}

const server = await createServer({
	configFile: false,
	logLevel: "error",
	server: { host: "localhost", port: 0 },
	plugins: [
		{
			name: "bench-page",
			configureServer(instance) {
				instance.middlewares.use("/__bench", (_request, response) => {
					response.setHeader("content-type", "text/html");
					response.end("<!doctype html><title>bench</title>");
				});
			},
		},
	],
});
await server.listen();
const address = server.httpServer.address();
const origin = `http://localhost:${address.port}`;

function report(engine, result, reference) {
	line(
		`${engine} tile ms median=${result.tileMedian} max=${result.tileMax} fixed=${result.tileFixed} (${tiles} tiles, 513 x 513 at 2 m)`,
	);
	line(
		`${engine} coarse field ms stride4=${result.coarseStride4} full=${result.coarseFull} (1025 x 1025 at 32 m)`,
	);
	line(
		`${engine} checksums heights=${result.heightsChecksum} pixels=${result.pixelsChecksum} coarse=${result.coarseChecksum}`,
	);
	line(
		`${engine} tile ms by ground: river=${result.riverMs} road=${result.roadMs} dry=${result.dryMs}`,
	);
	if (reference) {
		const same =
			result.riverSum === reference.riverSum &&
			result.roadSum === reference.roadSum &&
			result.drySum === reference.drySum &&
			result.heightsChecksum === reference.heightsChecksum &&
			result.pixelsChecksum === reference.pixelsChecksum &&
			result.coarseChecksum === reference.coarseChecksum;
		line(`${engine} checksums equal to node: ${same}`);
		if (!same) process.exitCode = 1;
	}
}

line(
	`node ${process.version} commit ${process.env.BENCH_COMMIT ?? "unrecorded"}`,
);
const node = await measure((path) => server.ssrLoadModule(path));
report("node", node);

const { chromium, webkit, firefox } = await import("@playwright/test");
const launchers = { chromium, webkit, firefox };
for (const name of engines) {
	let browser;
	try {
		const wsl = existsSync("/usr/lib/wsl/lib");
		browser = await launchers[name].launch({
			headless: true,
			env:
				name === "chromium" && wsl
					? {
							...process.env,
							GALLIUM_DRIVER: process.env.GALLIUM_DRIVER || "d3d12",
							MESA_D3D12_DEFAULT_ADAPTER_NAME:
								process.env.MESA_D3D12_DEFAULT_ADAPTER_NAME || "NVIDIA",
						}
					: process.env,
			args:
				name === "chromium"
					? [
							"--use-gl=angle",
							"--use-angle=gl-egl",
							"--ignore-gpu-blocklist",
							"--enable-gpu",
						]
					: [],
		});
	} catch (error) {
		line(`${name} not measured: ${String(error.message).split("\n")[0]}`);
		continue;
	}
	const page = await browser.newPage();
	await page.goto(`${origin}/__bench`);
	const gpu = await page.evaluate(() => {
		const context = document.createElement("canvas").getContext("webgl2");
		const info = context?.getExtension("WEBGL_debug_renderer_info");
		return info
			? context.getParameter(info.UNMASKED_RENDERER_WEBGL)
			: "unknown";
	});
	line(`${name} ${await browser.version()} webgl renderer: ${gpu}`);
	const result = await page.evaluate(
		async ({ origin: base, tiles: count, seed, fixed, paths, water }) => {
			const code = `
				self.onmessage = async ({ data }) => {
					const { base, count, seed, fixed, paths, water } = data;
					const load = (path) => import(base + path);
					const { generateTile } = await load(paths.tile);
					const { generateCoarseField } = await load(paths.coarse);
					const { checksum } = await load(paths.checksum);
					const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
					const ms = (x) => Number(x.toFixed(1));
					const out = {};
					generateTile(seed, 0, 0);
					const times = [];
					for (let i = 0; i < count; i++) {
						const s = performance.now();
						generateTile(seed, i * 3 - 6, i * 2 - 4);
						times.push(performance.now() - s);
					}
					out.tileMedian = ms(median(times));
					out.tileMax = ms(Math.max(...times));
					let s = performance.now();
					const tile = generateTile(seed, fixed.tx, fixed.ty);
					out.tileFixed = ms(performance.now() - s);
					out.heightsChecksum = checksum(tile.heights);
					out.pixelsChecksum = checksum(tile.pixels);
					for (const [name, at] of Object.entries(water)) {
						generateTile(seed, at[0], at[1]);
						const times = [];
						let last;
						for (let i = 0; i < 3; i++) {
							const t = performance.now();
							last = generateTile(seed, at[0], at[1]);
							times.push(performance.now() - t);
						}
						out[name + "Ms"] = ms(median(times));
						out[name + "Sum"] = checksum(last.heights) + checksum(last.pixels);
					}
					s = performance.now();
					generateCoarseField(seed, 4);
					out.coarseStride4 = ms(performance.now() - s);
					s = performance.now();
					const field = generateCoarseField(seed, 1);
					out.coarseFull = ms(performance.now() - s);
					out.coarseChecksum = checksum(field.heights);
					self.postMessage(out);
				};`;
			const url = URL.createObjectURL(
				new Blob([code], { type: "text/javascript" }),
			);
			const worker = new Worker(url, { type: "module" });
			return new Promise((resolve, reject) => {
				worker.onmessage = ({ data }) => resolve(data);
				worker.onerror = (event) => reject(new Error(event.message));
				worker.postMessage({ base, count, seed, fixed, paths, water });
			});
		},
		{
			origin,
			tiles,
			seed: SEED,
			fixed: FIXED,
			water: WATER,
			paths: { tile: TILE, coarse: COARSE, checksum: CHECKSUM },
		},
	);
	report(`${name} worker`, result, node);
	await browser.close();
}
await server.close();
