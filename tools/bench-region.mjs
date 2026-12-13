import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { captureThemes } from "./capture-themes.mjs";

const [label = "candidate", ...options] = process.argv.slice(2);
const software = options.includes("--software");
const capturesOnly = options.includes("--captures-only");
const captures = capturesOnly || options.includes("--captures");
const themes = captures ? captureThemes() : [];
const passes = options.includes("--passes");
const compact = options.includes("--compact");
const near = options.includes("--near");
// --static holds the first view: no streaming, the frame a player sees standing still (M-2213).
const still = options.includes("--static");
// --cpuprofile records the main thread over the measured frames and prints the functions that took the most time.
const cpuProfile = options.includes("--cpuprofile");
// --dpr=N sets the device pixel ratio: 2 draws a page as a Retina screen does, with four times the pixels.
const pixelRatio = Number(
	options.find((option) => option.startsWith("--dpr="))?.slice(6) ?? 1,
);
// --settle=S waits S seconds at the first view before measuring, so the first tiles have streamed in.
const settle = Number(
	options.find((option) => option.startsWith("--settle="))?.slice(9) ?? 0,
);
// --size=WxH sets the page size, 1920x1080 by default.
const sized = options
	.find((option) => option.startsWith("--size="))
	?.slice(7)
	.split("x")
	.map(Number);
const out = ".jarvis-artifacts";
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
	headless: !options.includes("--headed"),
	channel: process.env.KINFALL_BENCH_CHANNEL,
	// On a WSL worker Mesa draws on the CPU unless pointed at the card's D3D12 driver.
	env:
		software || !existsSync("/usr/lib/wsl/lib")
			? process.env
			: {
					...process.env,
					GALLIUM_DRIVER: process.env.GALLIUM_DRIVER || "d3d12",
					MESA_D3D12_DEFAULT_ADAPTER_NAME:
						process.env.MESA_D3D12_DEFAULT_ADAPTER_NAME || "NVIDIA",
				},
	args: [
		...(software
			? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
			: ["--enable-gpu", "--disable-frame-rate-limit", "--disable-gpu-vsync"]),
	],
});
const base = process.env.KINFALL_BENCH_URL ?? "http://localhost:4173";
const modes = {
	full: "",
	terrain: "",
	ground: "",
	vegetation: "flora",
	shadows: "shadows",
	post: "ssao,bloom,dof",
	// One post-processing effect off at a time, to tell their costs apart.
	ssao: "ssao",
	bloom: "bloom",
	dof: "dof",
};
const regionViews = [
	{ x: 1030, z: 1030, distance: 22, yaw: Math.PI / 2, pitch: 0.84 },
	{ x: 1084, z: 1035, distance: 45, yaw: Math.PI / 2, pitch: 1.03 },
	{ x: 1110, z: 1070, distance: 92, yaw: 2.4, pitch: 0.15 },
];
// Keep the character in the foot IK range for the whole measurement.
const views = near
	? [
			{ x: 1030, z: 1030, distance: 12, yaw: Math.PI / 2, pitch: 0.68 },
			{ x: 1032, z: 1030, distance: 18, yaw: Math.PI / 2, pitch: 0.8 },
			{ x: 1034, z: 1032, distance: 26, yaw: 2.4, pitch: 0.65 },
		]
	: regionViews;
const percentile = (values, p) => {
	values.sort((a, b) => a - b);
	return values.length
		? Number(values[Math.ceil(values.length * p) - 1].toFixed(2))
		: null;
};
const stats = (values) => ({
	median: percentile(values, 0.5),
	p95: percentile(values, 0.95),
});
async function open(mode, viewport, colorScheme, capture = false) {
	const page = await browser.newPage({
		viewport,
		deviceScaleFactor: pixelRatio,
		colorScheme,
		reducedMotion: near ? "no-preference" : "reduce",
	});
	if (capture && software) {
		await page.addInitScript(() => {
			localStorage.setItem(
				"kinfall.settings",
				JSON.stringify({
					graphics: {
						preset: "custom",
						resolution: 0.75,
						occlusion: false,
						depthOfField: false,
					},
				}),
			);
		});
	}
	page.on("pageerror", (error) => console.error(error));
	page.on("console", (message) => {
		if (message.type() === "error") console.error(message.text());
	});
	await page.goto(
		new URL(`/?region=1&regionProfile=${mode}&off=${modes[mode]}`, base).href,
	);
	await page.waitForFunction(
		() => Boolean(window.kinfallRegionProfile),
		undefined,
		{ timeout: 120_000 },
	);
	const gpu = await page.evaluate(() => window.kinfallRegionProfile.gpu);
	if (
		!software &&
		/SwiftShader|llvmpipe|softpipe|software|unknown/i.test(gpu)
	) {
		throw new Error(
			`Hardware run refused: WebGL draws on the CPU (${gpu}). Check nvidia-smi, or use --software.`,
		);
	}
	await page.waitForFunction(
		({ frames, dress }) => {
			const profile = window.kinfallRegionProfile;
			return profile.count() >= frames && (!dress || profile.dressed());
		},
		{ frames: capture || compact ? 15 : 30, dress: mode !== "vegetation" },
		{ timeout: 120_000 },
	);
	return page;
}
const size = sized
	? { width: sized[0], height: sized[1] }
	: compact && software
		? { width: 640, height: 360 }
		: { width: 1920, height: 1080 };
const results = {};
try {
	const selected = options
		.find((option) => option.startsWith("--only="))
		?.slice(7)
		.split(",");

	const routeModes = selected ?? (passes ? Object.keys(modes) : ["full"]);
	for (const mode of capturesOnly ? [] : routeModes) {
		if (!Object.hasOwn(modes, mode)) throw new Error(`Unknown pass: ${mode}`);
		const page = await open(mode, size, "light");
		if (settle) {
			await page.evaluate((views) => {
				window.kinfallRegionProfile.view = views[0];
			}, views);
			await page.waitForTimeout(settle * 1000);
		}
		const session = cpuProfile
			? await page.context().newCDPSession(page)
			: undefined;
		if (session) {
			await session.send("Profiler.enable");
			await session.send("Profiler.setSamplingInterval", { interval: 200 });
			await session.send("Profiler.start");
		}
		const result = await page.evaluate(
			async ({ views, still, count }) => {
				const profile = window.kinfallRegionProfile;
				const wait = () => new Promise(requestAnimationFrame);
				const frame = async () => {
					const count = profile.count();
					do await wait();
					while (profile.count() === count);
				};
				profile.view = views[0];
				for (let i = 0; i < 10; i++) await frame();
				profile.begin();
				for (let leg = 1; leg < views.length; leg++) {
					const from = views[leg - 1];
					const to = views[leg];
					for (let i = 1; i <= count; i++) {
						profile.view = still
							? views[0]
							: Object.fromEntries(
									Object.keys(from).map((key) => [
										key,
										from[key] + ((to[key] - from[key]) * i) / count,
									]),
								);
						await frame();
					}
				}
				await profile.end();
				const canvas = document.querySelector("canvas");
				return {
					gpu: profile.gpu,
					gpuTimer: profile.gpuTimer,
					samples: profile.samples,
					size: [canvas.width, canvas.height],
				};
			},
			{ views, still, count: compact && software ? 12 : software ? 24 : 45 },
		);
		if (session) {
			const { profile } = await session.send("Profiler.stop");
			await writeFile(
				`${out}/region-${label}-${mode}.cpuprofile`,
				JSON.stringify(profile),
			);
			const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
			const self = new Map();
			const gaps = profile.timeDeltas;
			profile.samples.forEach((id, index) => {
				const { functionName, url, lineNumber } = nodes.get(id).callFrame;
				const name = `${functionName || "(anonymous)"} ${url.split("/").pop()}:${lineNumber + 1}`;
				self.set(name, (self.get(name) ?? 0) + (gaps[index] ?? 0) / 1000);
			});
			const total = [...self.values()].reduce((sum, ms) => sum + ms, 0);
			console.log(
				`CHECK cpu profile ${mode}: ${total.toFixed(0)} ms sampled; most self time:`,
			);
			for (const [name, ms] of [...self]
				.sort((a, b) => b[1] - a[1])
				.slice(0, 25))
				console.log(`  ${ms.toFixed(0).padStart(6)} ms  ${name}`);
		}
		results[mode] = {
			gpu: result.gpu,
			gpuTimer: result.gpuTimer,
			size: result.size,
			frames: result.samples.length,
			gpuFrames: result.samples.filter(({ gpu }) => gpu !== null).length,
			frame: stats(result.samples.map((sample) => sample.frame)),
			cpu: stats(result.samples.map((sample) => sample.cpu)),
			gpuTime: stats(
				result.samples.flatMap(({ gpu }) => (gpu === null ? [] : [gpu])),
			),
		};
		const systems = Object.keys(result.samples[0]?.systems ?? {});
		results[mode].systems = Object.fromEntries(
			systems.map((name) => [
				name,
				Object.fromEntries(
					["cpu", "draws", "instances"].map((metric) => [
						metric,
						stats(result.samples.map((sample) => sample.systems[name][metric])),
					]),
				),
			]),
		);
		results[mode].slowFrames = result.samples.flatMap((sample, index) => {
			if (sample.frame <= 16) return [];
			const active = Object.entries(sample.systems)
				.filter(
					([, system]) =>
						system.cpu > 0 || system.draws > 0 || system.instances > 0,
				)
				.sort(([, a], [, b]) => b.cpu - a.cpu);
			return [
				{
					index,
					frame: sample.frame,
					cpu: sample.cpu,
					gpu: sample.gpu,
					systems: Object.fromEntries(active),
					otherCpu:
						sample.cpu -
						active.reduce((sum, [, system]) => sum + system.cpu, 0),
					outsideCpu: sample.frame - sample.cpu,
				},
			];
		});
		results[mode].samples = result.samples;
		const { median, p95 } = results[mode].frame;
		const fps = (ms) => (ms ? Number((1000 / ms).toFixed(2)) : null);
		results[mode].fps = { median: fps(median), atP95FrameTime: fps(p95) };
		const { samples, slowFrames, ...summary } = results[mode];
		console.log(
			mode,
			JSON.stringify({ ...summary, slowFrames: slowFrames.length }),
		);
		await writeFile(
			`${out}/region-${label}.json`,
			JSON.stringify(results, null, 2),
		);
		await page.close();
	}
	if (captures) {
		for (const [viewSize, viewport] of [
			["desktop", { width: 1280, height: 800 }],
			["mobile", { width: 375, height: 800 }],
		]) {
			for (const theme of themes) {
				const page = await open("full", viewport, theme, true);
				for (const [index, view] of views.entries()) {
					await page.evaluate((view) => {
						window.kinfallRegionProfile.held = false;
						window.kinfallRegionProfile.view = view;
					}, view);
					const count = await page.evaluate(() =>
						window.kinfallRegionProfile.count(),
					);
					await page.waitForFunction(
						(count) => window.kinfallRegionProfile.count() >= count + 12,
						count,
					);
					await page.evaluate(() => {
						window.kinfallRegionProfile.held = true;
					});
					await page.screenshot({
						timeout: 120_000,
						path: `${out}/region-${label}-${viewSize}-${theme}-${index + 1}.png`,
					});
				}
				await page.close();
			}
		}
	}
} finally {
	await browser.close();
}
