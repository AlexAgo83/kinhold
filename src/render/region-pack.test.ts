import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import type { Dog } from "../sim/pack";
import type { fordPawnModels } from "./ford-pawns";
import { regionPack } from "./region-pack";

test("a hostile's clip is stepped in milliseconds, the unit the pose takes", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const steps: number[] = [];
	const makePawn = (() => ({
		dress() {},
		draw() {},
		pose: (_pose: string, elapsed: number) => {
			steps.push(elapsed);
			return true;
		},
	})) as unknown as ReturnType<typeof fordPawnModels>;
	const pack = regionPack(
		{ dataset: {} } as unknown as HTMLCanvasElement,
		scene,
		makePawn,
		() => 0,
	);
	const dogs = [{ x: 0, y: 0, heading: 0, state: "roam" }] as unknown as Dog[];
	pack.sync(dogs, 1000, false);
	pack.sync(dogs, 1100, false);
	// A tenth of a second later the pose is told 100, not 0.1: a clip then plays at its own speed.
	expect(steps.at(-1)).toBe(100);
	engine.dispose();
});
