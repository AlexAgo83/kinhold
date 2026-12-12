import { Effect } from "@babylonjs/core/Materials/effect.js";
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

const bumpSource = "return normalize(TBN*map);";
let bumpFixed = false;

/**
 * TerrainMaterial builds its normal-map tangent frame from the screen derivatives of the position and the UVs.
 * That frame is only right for a right-handed scene: in a left-handed one it comes out negated, so the detail
 * normals of the ground are read upside down and the relief lights from the wrong side. The standard handedness
 * negates the sampled normal's tangent plane in the shader source, once, before the first ground material
 * compiles; the mirrored handedness never touches the shader.
 * `groundDebug=raw` leaves the shader as it is, for the capture tool that compares the two.
 */
export function fixGroundBump(
	handedness = worldHandedness(),
	search = typeof location === "undefined" ? "" : location.search,
) {
	if (handedness !== "standard" || bumpFixed) return;
	if (groundFlag("raw", search)) return;
	const source = Effect.ShadersStore.terrainPixelShader;
	if (!source?.includes(bumpSource)) return;
	// groundDebug=map:sx,sy,sz tries other signs for the capture sweep.
	const signs = /map:(-?1),(-?1),(-?1)/.exec(groundDebug(search) ?? "");
	const [sx, sy, sz] = signs ? signs.slice(1) : ["-1", "-1", "1"];
	Effect.ShadersStore.terrainPixelShader = source.replace(
		bumpSource,
		`map=vec3(${sx}.*map.x,${sy}.*map.y,${sz}.*map.z);return normalize(TBN*map);`,
	);
	bumpFixed = true;
	console.info(`CHECK ground bump signs ${sx} ${sy} ${sz}`);
}

/** The `groundDebug` value of the page URL (capture tool only): "raw" keeps the shader, "nobump" drops the detail normals. */
export function groundDebug(
	search = typeof location === "undefined" ? "" : location.search,
) {
	return new URLSearchParams(search).get("groundDebug");
}

/** Whether the capture tool asked for one `groundDebug` flag; flags are joined with a plus sign. */
export function groundFlag(
	name: string,
	search = typeof location === "undefined" ? "" : location.search,
) {
	return (groundDebug(search) ?? "").split("+").includes(name);
}
