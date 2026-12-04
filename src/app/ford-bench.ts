import { fordField, fordFieldEncounter } from "../../content/ford-field";
import { resources } from "../render/bench-resources";
import { percentile } from "../render/bench-scene";
import { createFordCamera } from "../render/ford-camera";
import { startFordScene } from "../render/ford-scene";
import { createCombat } from "../sim/combat";

const warmupMs = 4_000;
const measurementMs = 36_000;

export async function startFordBench(canvas: HTMLCanvasElement) {
	const publish = (status: string, reason?: string, result?: object) => {
		window.kinfallRenderBench = { status, reason, result };
	};
	publish(resources.loading);
	try {
		const setup = fordFieldEncounter();
		const result = createCombat(setup, 41027).snapshot();
		const origin = fordField.ferry;
		canvas.style.width = "1280px";
		canvas.style.height = "720px";
		document.body.append(canvas);
		const rig = createFordCamera(origin, fordField.side, false);
		const view = await startFordScene(canvas, fordField, rig, () => false, {
			benchmark: true,
		});
		const destinations = [
			origin,
			...fordField.landmarks.map(({ x, z }) => ({ x, y: z })),
		];
		const residents = destinations.flatMap((site, index) =>
			Array.from({ length: 5 }, (_, i) => ({
				id: index * 5 + i,
				kind: index === 3 ? ("raider" as const) : ("villager" as const),
				point: { x: site.x + 2.5 * (i - 2), y: site.y - 5 },
			})),
		);
		view.paintMap(undefined, residents);
		rig.zoom(800);
		const renderer = view.metrics().renderer;
		const gpuClass =
			!renderer || resources.maskedRenderer.test(renderer)
				? resources.unknown
				: resources.softwareRenderer.test(renderer)
					? resources.software
					: resources.hardware;
		const frames: number[] = [];
		const draws: number[] = [];
		const meshes: number[] = [];
		const point = { ...origin };
		const started = performance.now();
		let previous = started;
		let segment = -1;
		publish(resources.running);
		function frame(now: number) {
			if (document.visibilityState !== "visible") {
				publish(resources.refused, resources.paused);
				return;
			}
			const elapsed = now - started;
			const step = Math.min(
				destinations.length - 1,
				Math.floor(
					Math.max(0, elapsed - warmupMs) /
						(measurementMs / destinations.length),
				),
			);
			const site = destinations[step] ?? origin;
			if (step !== segment) {
				segment = step;
				point.x = site.x;
				point.y = site.y;
				const fighters = result.fighters.map((fighter, i) => ({
					...fighter,
					x: site.x - 3 + i * 2,
					y: site.y - 5,
				}));
				const lead = fighters[0];
				if (lead && step === 3) {
					fighters.push({
						...lead,
						id: -1,
						kind: "wolf",
						side: "raiders",
						x: site.x + 4,
						phase: "windUp",
					});
				}
				view.paint(fighters, new Set(), undefined, [], true, 12);
			}
			rig.orbit(0.5);
			view.frame(Math.min(now - previous, 50), point, point);
			const metrics = view.metrics();
			if (elapsed >= warmupMs && canvas.dataset.ready && metrics.drawCalls) {
				frames.push(now - previous);
				draws.push(metrics.drawCalls);
				meshes.push(metrics.activeMeshes);
			}
			previous = now;
			if (elapsed < warmupMs + measurementMs) {
				requestAnimationFrame(frame);
				return;
			}
			if (frames.length < 20) {
				publish(resources.refused, resources.insufficientFrames);
				return;
			}
			const { models, width, height } = metrics;
			publish(resources.complete, undefined, {
				scene: "ford",
				quality: "default",
				gpuClass,
				width,
				height,
				models,
				warmupMs,
				measurementMs,
				samples: frames.length,
				frameTimeMs: {
					median: percentile(frames, 0.5),
					p95: percentile(frames, 0.95),
				},
				medianDrawCalls: percentile(draws, 0.5),
				medianActiveMeshes: percentile(meshes, 0.5),
			});
		}
		requestAnimationFrame(frame);
	} catch (error) {
		console.error(error);
		publish(resources.refused, resources.setupFailed);
	}
}
