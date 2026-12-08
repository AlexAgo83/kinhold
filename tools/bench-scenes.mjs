// Frame time and draw calls of three region scenes on the low and medium presets, on the graphics card:
//   node tools/bench-scenes.mjs <label> [--presets=medium,low] [--frames=180]
// idle: the new game's start, camera still. fight: three members and three wolves biting, with the hover
// outline never shown, then on a member, then after the pointer left. wind: low over the meadow's swaying flora. The frame limit
// is lifted, so frame times show the real headroom. Needs a built preview at KINFALL_BENCH_URL (default
// http://localhost:4173); writes .jarvis-artifacts/scenes-<label>.json.
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const [label = "candidate", ...options] = process.argv.slice(2);
const option = (name, fallback) =>
	options
		.find((value) => value.startsWith(`--${name}=`))
		?.slice(name.length + 3) ?? fallback;
const presetNames = option("presets", "medium,low").split(",");
const frames = Number(option("frames", "180"));
const base = process.env.KINFALL_BENCH_URL ?? "http://localhost:4173";
const out = ".jarvis-artifacts";
await mkdir(out, { recursive: true });

// The same values as src/ui/settings.ts: the stored graphics are laid over the high preset.
const presets = {
	low: {
		preset: "low",
		shadows: false,
		occlusion: false,
		bloom: false,
		depthOfField: false,
		vegetation: 0.5,
		blur: 1,
		resolution: 0.75,
	},
	medium: {
		preset: "medium",
		shadows: true,
		occlusion: false,
		bloom: true,
		depthOfField: true,
		vegetation: 0.75,
		blur: 1,
		resolution: 1,
	},
};
const start = { x: 1030, y: 1030 };
const fightSave = {
	version: 5,
	scene: "region",
	region: "thistlewake",
	day: 1,
	hour: 10,
	company: [0, 1.6, 3.2].map((dx) => ({
		character: null,
		position: { x: start.x + dx, y: start.y },
		heading: 0,
		orders: { gait: "walk", task: "idle", goals: [], wood: 0 },
	})),
	selected: 0,
	session: {
		speed: 1,
		selected: true,
		others: [1, 2],
		groups: [],
		pack: {
			// Tough wolves, so the fight lasts the whole measurement.
			dogs: [0, 1.6, 3.2].map((dx, prey) => ({
				x: start.x + dx,
				y: start.y + 1.3,
				heading: Math.PI,
				health: 600,
				maxHealth: 600,
				melee: 2,
				parry: 2,
				state: "bite",
				next: 0,
				prey,
			})),
			spawnedOn: 1,
			raidedOn: 1,
			seen: true,
			clock: 0,
			stances: ["attack", "attack", "attack"],
			fallen: [],
			memberNext: [0, 0, 0],
		},
	},
};
const scenes = {
	idle: { url: "/?region=1&regionProfile=full" },
	fight: {
		url: "/?region=1&load=1&slot=bench&regionProfile=full",
		save: fightSave,
		view: { x: start.x + 1.6, z: start.y, distance: 11, yaw: 0, pitch: 0.55 },
	},
	wind: {
		url: "/?region=1&regionProfile=full",
		view: { x: 1030, z: 1030, distance: 14, yaw: Math.PI / 2, pitch: 0.3 },
	},
};

const browser = await chromium.launch({
	args: [
		"--use-gl=angle",
		"--use-angle=gl-egl",
		"--ignore-gpu-blocklist",
		"--enable-gpu",
		"--disable-frame-rate-limit",
		"--disable-gpu-vsync",
	],
});
const percentile = (values, p) => {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted.length
		? Number(sorted[Math.ceil(sorted.length * p) - 1].toFixed(2))
		: null;
};
const stats = (values) => ({
	median: percentile(values, 0.5),
	p95: percentile(values, 0.95),
});
const summary = (samples) => ({
	frames: samples.length,
	frame: stats(samples.map((s) => s.frame)),
	cpu: stats(samples.map((s) => s.cpu)),
	gpu: stats(samples.flatMap((s) => (s.gpu === null ? [] : [s.gpu]))),
	draws: stats(samples.map((s) => s.draws)),
	systems: Object.fromEntries(
		Object.keys(samples[0]?.systems ?? {}).map((name) => [
			name,
			{
				cpu: stats(samples.map((s) => s.systems[name].cpu)).median,
				draws: stats(samples.map((s) => s.systems[name].draws)).median,
			},
		]),
	),
});

async function measure(page) {
	return page.evaluate(async (count) => {
		const profile = window.kinfallRegionProfile;
		const frame = async () => {
			const seen = profile.count();
			do await new Promise(requestAnimationFrame);
			while (profile.count() === seen);
		};
		for (let i = 0; i < 20; i++) await frame();
		profile.begin();
		for (let i = 0; i < count; i++) await frame();
		await profile.end();
		profile.held = false;
		return structuredClone(profile.samples);
	}, frames);
}

const results = {};
try {
	for (const preset of presetNames) {
		for (const [name, scene] of Object.entries(scenes)) {
			const page = await browser.newPage({
				viewport: { width: 1920, height: 1080 },
			});
			page.on("pageerror", (error) => console.error(error));
			await page.addInitScript(
				({ graphics, save }) => {
					localStorage.setItem(
						"kinfall.settings",
						JSON.stringify({ graphics, pauseOnFight: false, frameLimit: 0 }),
					);
					if (save)
						localStorage.setItem(
							"kinfall.saves",
							JSON.stringify([
								{
									id: "bench",
									save,
									kind: "manual",
									place: "thistlewake",
									savedAt: 1,
								},
							]),
						);
				},
				{ graphics: presets[preset], save: scene.save },
			);
			await page.goto(new URL(scene.url, base).href);
			await page.waitForFunction(
				() =>
					window.kinfallRegionProfile?.count() >= 30 &&
					window.kinfallRegionProfile.dressed(),
				undefined,
				{ timeout: 180_000 },
			);
			const gpu = await page.evaluate(() => window.kinfallRegionProfile.gpu);
			if (/SwiftShader|llvmpipe|software|unknown/i.test(gpu))
				throw new Error(`Hardware run refused: ${gpu}`);
			if (scene.view)
				await page.evaluate((view) => {
					window.kinfallRegionProfile.view = view;
				}, scene.view);
			const canvas = page.locator("canvas.kf-base-canvas");
			const runs = {};
			if (name === "fight") {
				// Never hovered yet, then the outline on a member, then the pointer moved away again.
				await page.mouse.move(5, 5);
				runs.neverHovered = summary(await measure(page));
				const lead = JSON.parse(
					(await canvas.getAttribute("data-player")) ?? "{}",
				).company?.[0]?.marker;
				const bounds = await canvas.boundingBox();
				await page.mouse.move(bounds.x + lead.x, bounds.y + lead.y, {
					steps: 4,
				});
				runs.hovered = await canvas.getAttribute("data-hover");
				runs.outlineOn = summary(await measure(page));
				await page.mouse.move(5, 5, { steps: 4 });
				runs.afterHover = summary(await measure(page));
			} else runs.still = summary(await measure(page));
			await page.screenshot({
				path: `${out}/scenes-${label}-${preset}-${name}.png`,
			});
			results[`${preset}/${name}`] = { gpu, ...runs };
			console.log(
				preset,
				name,
				JSON.stringify(
					Object.fromEntries(
						Object.entries(runs).map(([k, v]) => [
							k,
							v.frame
								? {
										frame: v.frame,
										gpu: v.gpu.median,
										draws: v.draws.median,
										cpu: v.cpu.median,
									}
								: v,
						]),
					),
				),
			);
			await page.close();
		}
	}
	await writeFile(
		`${out}/scenes-${label}.json`,
		JSON.stringify(results, null, 2),
	);
} finally {
	await browser.close();
}
