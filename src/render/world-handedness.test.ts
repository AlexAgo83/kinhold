import { Material } from "@babylonjs/core/Materials/material.js";
import { expect, test } from "vitest";
import { faceGround, worldHandedness } from "./world-handedness";

test("the world stays mirrored unless a test or capture asks for the standard handedness", () => {
	expect(worldHandedness("")).toBe("mirrored");
	expect(worldHandedness("?handedness=mirrored")).toBe("mirrored");
	expect(worldHandedness("?handedness=other")).toBe("mirrored");
	expect(worldHandedness("?seed=7&handedness=standard")).toBe("standard");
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
