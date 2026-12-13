import { Material } from "@babylonjs/core/Materials/material.js";
import { expect, test } from "vitest";
import { faceGround, worldHandedness } from "./world-handedness";

test("the world is standard (east on the right) unless a comparison asks for the old mirror (M-2231)", () => {
	expect(worldHandedness("")).toBe("standard");
	expect(worldHandedness("?handedness=standard")).toBe("standard");
	expect(worldHandedness("?handedness=other")).toBe("standard");
	expect(worldHandedness("?seed=7&handedness=mirrored")).toBe("mirrored");
});

test("ground meshes change their side orientation in the standard handedness only", () => {
	const mesh = { overrideMaterialSideOrientation: null as number | null };
	expect(
		faceGround(mesh as never, "mirrored").overrideMaterialSideOrientation,
	).toBeNull();
	expect(
		faceGround(mesh as never, "standard").overrideMaterialSideOrientation,
	).toBe(Material.CounterClockWiseSideOrientation);
});
