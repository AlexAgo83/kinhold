import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test, vi } from "vitest";
import { worldLife } from "./world-life";

// The real light builds shadow maps and loads textures; what matters here is that it starts the fog at its own
// default, as `fordLight` does (0.0042), so the density worldLife keeps as the dry one can be checked.
vi.mock("./ford-light", () => ({
	fordLight: (scene: Scene) => {
		scene.fogDensity = 0.0042;
		return () => undefined;
	},
}));

const game = {
	hour: () => 12,
	quality: () => "low" as const,
	reducedMotion: () => true,
};

test("the fog density given to the world life is the dry density kept from the first frame", () => {
	const scene = new Scene(new NullEngine());
	const light = worldLife(scene, () => 14, game, 0.00055);
	light(12);
	light(12);
	expect(scene.fogDensity).toBeCloseTo(0.00055, 8);
});

test("without a density the light's own default stays in force", () => {
	const scene = new Scene(new NullEngine());
	const light = worldLife(scene, () => 14, game);
	light(12);
	expect(scene.fogDensity).toBeCloseTo(0.0042, 8);
});

test("the biome look is read on the first frame where the camera stands, then again once it has moved 8 m", async () => {
	const { FreeCamera } = await import("@babylonjs/core/Cameras/freeCamera.js");
	const { Vector3 } = await import("@babylonjs/core/Maths/math.vector.js");
	const scene = new Scene(new NullEngine());
	const camera = new FreeCamera("eye", new Vector3(100, 10, 200), scene);
	const reads: [number, number][] = [];
	const one = [1, 1, 1] as const;
	const light = worldLife(
		scene,
		() => 14,
		game,
		0.00055,
		(x, z) => {
			reads.push([Math.round(x), Math.round(z)]);
			return {
				share: 1,
				ground: one,
				plant: one,
				rock: one,
				fog: { noon: one, dusk: one, add: 0.0016, mul: 3 },
				sun: { noon: one, dusk: one },
				ambient: { noon: one, dusk: one },
				grade: {
					noon: { hue: 0, density: 0, saturation: 0, exposure: 0 },
					dusk: { hue: 0, density: 0, saturation: 0, exposure: 0 },
				},
			};
		},
	);
	light(12);
	expect(reads).toEqual([[100, 200]]);
	expect(scene.fogDensity).toBeCloseTo((0.00055 + 0.0016) * 3, 8);
	camera.position.x = 105;
	light(12);
	expect(reads).toHaveLength(1);
	camera.position.x = 110;
	light(12);
	expect(reads).toHaveLength(2);
});
