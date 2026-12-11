import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { expect, test, vi } from "vitest";
import { followLight, saltScaleNow, trackSalt } from "./salt-light";
import { saltTint } from "./salt-tint";

const patch = () => {
	const updates: Float32Array[] = [];
	const disposals: (() => void)[] = [];
	const mesh = {
		updateVerticesData: (_kind: string, data: Float32Array) =>
			updates.push(Float32Array.from(data)),
		onDisposeObservable: { addOnce: (run: () => void) => disposals.push(run) },
	} as unknown as Mesh;
	return { mesh, updates, disposals };
};

const full = 255 - 15 * 16;

test("a patch is rewritten when the light cools, a couple a frame, and its blue falls", () => {
	const patches = [patch(), patch(), patch()];
	for (const { mesh } of patches)
		trackSalt(mesh, new Float32Array([1, 1, 0.5 * saltTint(full)[2], 1]), [
			{ at: 2, chain: 0.5, alpha: full },
		]);
	followLight(1);
	expect(patches.every((one) => one.updates.length === 0)).toBe(true);
	followLight(1.7);
	expect(saltScaleNow()).toBeLessThan(1);
	expect(patches.filter((one) => one.updates.length > 0)).toHaveLength(2);
	followLight(1.7);
	expect(patches.every((one) => one.updates.length === 1)).toBe(true);
	const blue = patches[0]?.updates[0]?.[2] ?? 0;
	expect(blue).toBeLessThan(0.5 * saltTint(full)[2]);
	// The light warms again: back to the noon blue.
	followLight(1);
	followLight(1);
	expect(patches[0]?.updates.at(-1)?.[2]).toBeCloseTo(
		0.5 * saltTint(full)[2],
		5,
	);
	for (const one of patches) for (const run of one.disposals) run();
	vi.restoreAllMocks();
});
