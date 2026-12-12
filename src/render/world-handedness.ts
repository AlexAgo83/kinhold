import { Material } from "@babylonjs/core/Materials/material.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";

/**
 * Which way the field's world is drawn (docs/design/world-handedness.md). "mirrored" is today's right-handed
 * region scene, where east appears on the left of the screen when the camera faces north; "standard" draws the
 * region left-handed, so east appears on the right. Every slice of the flip keys on this one value; the last
 * slice makes "standard" the default and removes the switch.
 */
export type WorldHandedness = "mirrored" | "standard";

/** The default, overridden by `?handedness=standard` for tests and captures only (never saved). */
export function worldHandedness(
	search = typeof location === "undefined" ? "" : location.search,
): WorldHandedness {
	return new URLSearchParams(search).get("handedness") === "standard"
		? "standard"
		: "mirrored";
}

/**
 * Ground meshes are wound for the right-handed (mirrored) scene. In the left-handed (standard) scene the same
 * triangles face the other way for Babylon's culling, so the ground draws its faces with the opposite side
 * orientation: positions, indices and normals stay as they are, so heights, seams and lighting are untouched.
 */
export function faceGround(mesh: Mesh, handedness = worldHandedness()) {
	if (handedness === "standard")
		mesh.overrideMaterialSideOrientation =
			Material.CounterClockWiseSideOrientation;
	return mesh;
}
