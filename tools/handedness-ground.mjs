/**
 * Slice 2 of the world handedness flip (docs/design/world-handedness.md): draws the same ground views in the
 * mirrored and the standard handedness on the graphics card, writes a capture of each, and prints CHECK lines
 * comparing the standard render with the mirrored one reflected left to right. Run it on a worker with a GPU:
 * `npm run handedness:ground`. It stops when WebGL draws on the CPU.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const out = new URL("../.jarvis-artifacts/", import.meta.url);
const check = (line) => console.log(`CHECK ${line}`);
const degrees = Math.PI / 180;
if (existsSync("/usr/lib/wsl/lib")) {
	process.env.GALLIUM_DRIVER ||= "d3d12";
	process.env.MESA_D3D12_DEFAULT_ADAPTER_NAME ||= "NVIDIA";
}
// Facing north (yaw 0) from the start, then the same ground from higher, over a seam of two tiles, and the horizon.
const allViews = [
	{ name: "arrival", at: { x: 512, y: 400 }, zoom: 22, pitch: 38 },
	{ name: "figure-close", at: { x: 512, y: 400 }, zoom: 5, pitch: 22 },
	{ name: "ford-overview", at: { x: 512, y: 400 }, zoom: 90, pitch: 62 },
	{ name: "seam", at: { x: 1024, y: 400 }, zoom: 40, pitch: 55 },
	{ name: "horizon", at: { x: 6200, y: 400 }, zoom: 120, pitch: 58, yaw: 90 },
];

// KH_VIEWS=arrival,seam runs only those views.
const wanted = process.env.KH_VIEWS?.split(",");
const views = wanted
	? allViews.filter(({ name }) => wanted.includes(name))
	: allViews;

// KH_MODES picks the renders, separated by semicolons (default mirrored;standard); the others take the ground detail apart for diagnosis.
const modeQueries = {
	mirrored: "&handedness=mirrored",
	standard: "&handedness=standard",
	"standard-raw": "&handedness=standard&groundDebug=raw",
	"standard-nobump": "&handedness=standard&groundDebug=nobump",
	"mirrored-nobump": "&groundDebug=nobump",
};
for (const sx of ["1", "-1"])
	for (const sy of ["1", "-1"])
		for (const sz of ["1", "-1"])
			modeQueries[`map:${sx},${sy},${sz}`] =
				`&handedness=standard&groundDebug=map:${sx},${sy},${sz}`;
modeQueries["mirrored-noshadow"] = "&groundDebug=noshadow";
modeQueries["standard-noshadow"] = "&handedness=standard&groundDebug=noshadow";
modeQueries["mirrored-flat"] = "&groundDebug=noshadow+nobump";
modeQueries["standard-flat"] =
	"&handedness=standard&groundDebug=noshadow+nobump";
const modes = (process.env.KH_MODES ?? "mirrored;standard").split(";");

const vite = await createServer({
	root: fileURLToPath(new URL("../", import.meta.url)),
	configFile: false,
	logLevel: "silent",
	server: { port: 0, host: "localhost" },
});
await vite.listen();
const base = vite.resolvedUrls?.local[0];
const browser = await chromium.launch({
	args: [
		"--use-gl=angle",
		"--use-angle=gl-egl",
		"--ignore-gpu-blocklist",
		"--enable-gpu",
		"--disable-gpu-compositing",
	],
});
mkdirSync(out, { recursive: true });
let failed = false;
try {
	const context = await browser.newContext({
		locale: "fr-CA",
		viewport: { width: 1280, height: 720 },
	});
	const page = await context.newPage();
	const renderer = await page.evaluate(() => {
		const gl = document.createElement("canvas").getContext("webgl2");
		const info = gl?.getExtension("WEBGL_debug_renderer_info");
		return info && gl
			? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
			: "no WebGL";
	});
	check(`renderer ${renderer}`);
	if (/llvmpipe|swiftshader|softpipe|no WebGL/i.test(renderer))
		throw new Error(`WebGL draws on the CPU (${renderer})`);

	// One saved game, with a fixed world seed, that every view loads.
	await page.goto(base);
	await page
		.getByRole("link", { name: "Nouvelle partie", exact: true })
		.click();
	await page.getByRole("textbox", { name: "Nom", exact: true }).fill("Avel");
	await page.getByRole("button", { name: "Commencer la partie" }).click();
	await page.locator("canvas[data-ready=true]").waitFor({ timeout: 120_000 });
	await page.getByRole("button", { name: /^Menu/ }).click();
	const pause = page.locator(".kf-pause[open]");
	await pause.getByRole("button", { name: "Sauvegarder", exact: true }).click();
	await pause.getByText("Partie sauvegardée", { exact: true }).waitFor();

	const shots = {};
	for (const handedness of modes) {
		for (const { name, at, zoom, pitch, yaw = 0 } of views) {
			const id = await page.evaluate(
				({ at, zoom, pitch, yaw }) => {
					const slots = JSON.parse(
						localStorage.getItem("kinfall.saves") ?? "[]",
					);
					for (const { save } of slots) {
						for (const member of save.company) {
							member.position.x = at.x;
							member.position.y = at.y;
						}
						save.worldSeed = 11;
						save.camera = {
							x: at.x,
							y: at.y,
							zoom,
							pitch,
							yaw,
							free: true,
							attached: false,
						};
					}
					localStorage.setItem("kinfall.saves", JSON.stringify(slots));
					return slots[0]?.id;
				},
				{ at, zoom, pitch: pitch * degrees, yaw: yaw * degrees },
			);
			const query = modeQueries[handedness] ?? "";
			await page.goto(`${base}?region=1&load=1&slot=${id}${query}`);
			await page
				.locator(".kf-loading")
				.waitFor({ state: "hidden", timeout: 120_000 });
			const canvas = page.locator(".kf-base-canvas[data-ready=true]");
			await canvas.waitFor({ timeout: 60_000 });
			// The ground tiles stream in after the first frame: wait for the detail tiles, then let the frames settle.
			for (let tries = 0; tries < 120; tries++) {
				if (Number(await canvas.getAttribute("data-detail-tiles")) > 1) break;
				await page.waitForTimeout(1000);
			}
			await page.waitForTimeout(8000);
			const file = `handedness-${handedness.replace(/[^a-z0-9-]/g, "_")}-${name}.png`;
			const png = await page.screenshot({
				path: fileURLToPath(new URL(file, out)),
			});
			shots[`${handedness}/${name}`] = png.toString("base64");
		}
	}

	// Compare each standard view with its mirrored view reflected left to right, in the page, pixel by pixel.
	const lowerShare = 0.5;
	for (const mode of modes.filter((mode) => mode !== "mirrored")) {
		// A standard render is reflected before it is compared; a mirrored one is not.
		const reflect = mode.startsWith("standard") || mode.startsWith("map:");
		for (const { name } of views) {
			const result = await page.evaluate(
				async ({ a, b, lowerShare, reflect }) => {
					const load = async (data) => {
						const bitmap = await createImageBitmap(
							await (await fetch(`data:image/png;base64,${data}`)).blob(),
						);
						const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
						const context = canvas.getContext("2d");
						context.drawImage(bitmap, 0, 0);
						return context.getImageData(0, 0, bitmap.width, bitmap.height);
					};
					const mirrored = await load(a);
					const standard = await load(b);
					const { width, height } = mirrored;
					let different = 0;
					let counted = 0;
					let sumDiff = 0;
					// Ground reads green or yellow, the sky blue or grey: count the ground pixels of each render.
					let groundMirrored = 0;
					let groundStandard = 0;
					// The contrast of each render: the standard deviation of the luminance over the lower half.
					let sumA = 0;
					let sumB = 0;
					let squareA = 0;
					let squareB = 0;
					for (let y = Math.floor(height * lowerShare); y < height; y++)
						for (let x = 0; x < width; x++) {
							const s = (y * width + x) * 4;
							const m = (y * width + (reflect ? width - 1 - x : x)) * 4;
							const lumaA =
								0.2126 * mirrored.data[m] +
								0.7152 * mirrored.data[m + 1] +
								0.0722 * mirrored.data[m + 2];
							const lumaB =
								0.2126 * standard.data[s] +
								0.7152 * standard.data[s + 1] +
								0.0722 * standard.data[s + 2];
							sumA += lumaA;
							sumB += lumaB;
							squareA += lumaA * lumaA;
							squareB += lumaB * lumaB;
							let worst = 0;
							for (let channel = 0; channel < 3; channel++) {
								const d = Math.abs(
									standard.data[s + channel] - mirrored.data[m + channel],
								);
								worst = Math.max(worst, d);
								sumDiff += d;
							}
							if (worst > 40) different++;
							if (standard.data[s + 1] > standard.data[s + 2] + 15)
								groundStandard++;
							if (mirrored.data[m + 1] > mirrored.data[m + 2] + 15)
								groundMirrored++;
							counted++;
						}
					const spread = (sum, square) =>
						Math.sqrt(Math.max(0, square / counted - (sum / counted) ** 2));
					return {
						contrastMirrored: spread(sumA, squareA),
						contrastStandard: spread(sumB, squareB),
						share: different / counted,
						mean: sumDiff / counted / 3,
						coverageMirrored: groundMirrored / counted,
						coverageStandard: groundStandard / counted,
					};
				},
				{
					a: shots[`mirrored/${name}`],
					b: shots[`${mode}/${name}`],
					lowerShare,
					reflect,
				},
			);
			check(
				`${mode} ${name}: lower half, ${(result.share * 100).toFixed(2)} % of pixels differ by more than 40/255 from the mirrored render${reflect ? " reflected" : ""}, mean channel difference ${result.mean.toFixed(2)}, luminance contrast ${result.contrastStandard.toFixed(2)} against ${result.contrastMirrored.toFixed(2)}`,
			);
			check(
				`${mode} ${name}: ground coverage of the lower half, mirrored reflected ${(result.coverageMirrored * 100).toFixed(2)} %, standard ${(result.coverageStandard * 100).toFixed(2)} %, gap ${(Math.abs(result.coverageMirrored - result.coverageStandard) * 100).toFixed(2)} points`,
			);
			if (Math.abs(result.coverageMirrored - result.coverageStandard) > 0.02)
				failed = true;
			writeFileSync(
				fileURLToPath(
					new URL(
						`handedness-${mode.replace(/[^a-z0-9-]/g, "_")}-${name}.json`,
						out,
					),
				),
				JSON.stringify({ view: name, mode, ...result }),
			);
		}
	}
} finally {
	await browser.close();
	await vite.close();
}
if (failed) process.exitCode = 1;
