import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { resources } from "./bench-resources";

type System = "terrain" | "characters" | "grass" | "shadows";
const empty = () => ({ terrain: 0, characters: 0, grass: 0, shadows: 0 });

/** CPU timings for world updates and main-pass draw submission, plus the shadow pass. */
export function regionTiming(scene: Scene, player: TransformNode) {
	let enabled = false;
	let mainPass = false;
	let last: number | undefined;
	let costs = empty();
	let frames: { frame: number; costs: ReturnType<typeof empty> }[] = [];
	let sums = empty();
	let frameSum = 0;
	scene.onBeforeDrawPhaseObservable.add(() => {
		mainPass = enabled;
	});
	scene.onAfterDrawPhaseObservable.add(() => {
		mainPass = false;
	});
	for (const light of scene.lights) {
		const map = light.getShadowGenerator()?.getShadowMap();
		if (!map) continue;
		let start = 0;
		map.onBeforeBindObservable.add(() => {
			if (enabled) start = performance.now();
		});
		map.onAfterUnbindObservable.add(() => {
			if (enabled) costs.shadows += performance.now() - start;
		});
	}
	function watch(mesh: Mesh) {
		const system =
			mesh.name === resources.ground ||
			mesh.name === "region-horizon" ||
			mesh.name.startsWith("river")
				? "terrain"
				: mesh.isDescendantOf(player)
					? "characters"
					: mesh.name.startsWith("ground-cover")
						? "grass"
						: undefined;
		if (!system) return;
		let start = 0;
		mesh.onBeforeRenderObservable.add(() => {
			if (mainPass) start = performance.now();
		});
		mesh.onAfterRenderObservable.add(() => {
			if (mainPass) costs[system] += performance.now() - start;
		});
	}
	for (const mesh of scene.meshes) if (mesh instanceof Mesh) watch(mesh);
	// Builders and loaders may assign names and parents after adding a mesh.
	scene.onNewMeshAddedObservable.add((mesh) =>
		queueMicrotask(() => {
			if (mesh instanceof Mesh && !mesh.isDisposed()) watch(mesh);
		}),
	);
	return {
		begin(wanted: boolean) {
			if (wanted !== enabled) {
				enabled = wanted;
				last = undefined;
				frames = [];
				sums = empty();
				frameSum = 0;
			}
			if (enabled) costs = empty();
		},
		measure<T>(system: System, update: () => T) {
			if (!enabled) return update();
			const start = performance.now();
			const result = update();
			costs[system] += performance.now() - start;
			return result;
		},
		end(now: number) {
			if (!enabled) return;
			const previous = last;
			last = now;
			if (previous === undefined) return;
			const frame = now - previous;
			if (frame <= 0) return;
			const removed = frames.length === 120 ? frames.shift() : undefined;
			frames.push({ frame, costs });
			frameSum += frame - (removed?.frame ?? 0);
			for (const system of [
				"terrain",
				"characters",
				"grass",
				"shadows",
			] as const)
				sums[system] += costs[system] - (removed?.costs[system] ?? 0);
		},
		read() {
			const count = frames.length;
			if (!count) return;
			return {
				frames: frames.map(({ frame }) => frame),
				frame: frameSum / count,
				terrain: sums.terrain / count,
				characters: sums.characters / count,
				grass: sums.grass / count,
				shadows: sums.shadows / count,
			};
		},
	};
}
