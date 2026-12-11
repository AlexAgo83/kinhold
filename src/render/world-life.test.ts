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
