// Renders the world map of a seed to a PNG, as the panel will draw it: the terrain and the fog from the pure pixel
// functions, the names and marks by a Chromium page (the labels need a real canvas and the game's serif).
// Every measure is printed with the CHECK prefix. Run it on a worker host, never on a developer workstation:
//   node tools/world-map-render.mjs [--seeds 11,1] [--mask demo|start|all|none|<256 hex digits>] [--locale fr|en]
//                                   [--side 1024] [--out captures]
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const argument = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`);
	return at >= 0 ? process.argv[at + 1] : fallback;
};
const seeds = argument("seeds", "11,1").split(",").map(Number);
const maskName = argument("mask", "demo");
const locale = argument("locale", "fr");
const side = Number(argument("side", "1024"));
const out = argument("out", process.env.KINFALL_CAPTURE_DIR ?? "captures");
const line = (text) => console.log(`CHECK ${text}`);
const ms = (value) => Number(value.toFixed(1));

const server = await createServer({
	configFile: false,
	logLevel: "error",
	server: { middlewareMode: true },
	appType: "custom",
});
const load = (path) => server.ssrLoadModule(path);
const { computeField } = await load("/src/app/world-field.ts");
const { drawMapPicture, worldMapImage } = await load(
	"/src/app/world-map-image.ts",
);
const { mapLabels, drawMapLabels } = await load(
	"/src/app/world-map-image-labels.ts",
);
const { createExplored, exploredFromSave, markExplored } = await load(
	"/src/sim/world-explored.ts",
);
const { createPlaceStates, visitPlaces } = await load(
	"/src/sim/world-places.ts",
);
const catalog = (await load(`/src/ui/catalogs/${locale}.json`)).default;
const msg = (key) => catalog[key] ?? key;

/** Points along a straight walk, every 500 m, marked as walked. */
function walk(explored, from, to) {
	const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 500);
	for (let step = 0; step <= steps; step++)
		markExplored(
			explored,
			from[0] + ((to[0] - from[0]) * step) / steps,
			from[1] + ((to[1] - from[1]) * step) / steps,
		);
}

/** The explored mask and the place states of a preset, or of a saved mask given as hex digits. */
function knowledge(name) {
	const explored = createExplored();
	const places = createPlaceStates();
	if (name === "all") {
		for (let x = -10000; x < 22528; x += 800)
			for (let y = -16000; y < 16384; y += 800) markExplored(explored, x, y);
	} else if (name === "start") {
		markExplored(explored, 0, 0);
	} else if (name === "demo") {
		walk(explored, [0, 0], [1030, 1030]);
		walk(explored, [1030, 1030], [7158, 3082]);
		walk(explored, [7158, 3082], [12000, 8200]);
		walk(explored, [0, 0], [1200, -9500]);
		for (const [x, y] of [
			[1030, 1030],
			[7158, 3082],
		])
			visitPlaces(places, x, y);
	} else if (name !== "none") {
		const saved = exploredFromSave(name);
		if (!saved) throw new Error("the mask is not 256 hex digits");
		return { explored: saved, places };
	}
	return { explored, places };
}

const slicing = {
	stop: () => false,
	progress: () => {},
	now: () => performance.now(),
	pause: async () => {},
	budget: Number.POSITIVE_INFINITY,
};

mkdirSync(out, { recursive: true });
const fontPath = resolve("assets/fonts/cormorant-garamond.woff2");
const html = `<!doctype html><meta charset="utf-8"><style>@font-face{font-family:"Cormorant Garamond";src:url("file://${fontPath}") format("woff2");font-weight:600 700}</style><canvas id="map"></canvas>`;
writeFileSync(resolve(out, "world-map-render.html"), html);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`file://${resolve(out, "world-map-render.html")}`);

for (const seed of seeds) {
	let started = performance.now();
	const field = await computeField(seed, 4, slicing);
	line(`seed ${seed} field 128 m ${ms(performance.now() - started)} ms`);
	started = performance.now();
	const map = worldMapImage(field, seed, side);
	line(
		`seed ${seed} terrain ${side} px painted once ${ms(performance.now() - started)} ms`,
	);
	const { explored, places } = knowledge(maskName);
	started = performance.now();
	const picture = map.compose(explored);
	line(`seed ${seed} first compose ${ms(performance.now() - started)} ms`);
	const final = Uint8ClampedArray.from(picture);
	markExplored(explored, -9000, 14000);
	started = performance.now();
	map.compose(explored);
	line(
		`seed ${seed} recompose after a new tile ${ms(performance.now() - started)} ms`,
	);
	started = performance.now();
	map.compose(explored);
	line(
		`seed ${seed} compose with nothing new ${ms(performance.now() - started)} ms`,
	);
	const labels = mapLabels({
		seed,
		explored: knowledge(maskName).explored,
		places,
		msg,
		side,
	});
	const data = Buffer.from(
		final.buffer,
		final.byteOffset,
		final.byteLength,
	).toString("base64");
	const png = await page.evaluate(
		async ({ data, side, labels, pictureSource, labelSource, scale }) => {
			await document.fonts.load('600 20px "Cormorant Garamond"');
			const canvas = document.getElementById("map");
			canvas.width = side;
			canvas.height = side;
			const context = canvas.getContext("2d");
			const bytes = Uint8ClampedArray.from(atob(data), (c) => c.charCodeAt(0));
			const picture = document.createElement("canvas");
			picture.width = picture.height = side;
			picture
				.getContext("2d")
				.putImageData(new ImageData(bytes, side, side), 0, 0);
			const drawPicture = new Function(`return (${pictureSource})`)();
			drawPicture(context, picture, 0, 0, side);
			const drawLabels = new Function(`return (${labelSource})`)();
			drawLabels(
				context,
				labels,
				'"Cormorant Garamond", Georgia, serif',
				scale,
			);
			return canvas.toDataURL("image/png").split(",")[1];
		},
		{
			data,
			side,
			labels,
			pictureSource: drawMapPicture.toString(),
			labelSource: drawMapLabels.toString(),
			scale: side / 1024,
		},
	);
	const tag = maskName.length > 12 ? "mask" : maskName;
	const file = resolve(out, `world-map-seed-${seed}-${tag}-${locale}.png`);
	writeFileSync(file, Buffer.from(png, "base64"));
	line(`seed ${seed} written ${file}`);
}
await browser.close();
await server.close();
