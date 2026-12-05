import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";

/** Body sliders for the generated humanoids: ratios around 1, and build from -1 (lean) to 1 (heavy). */
const proportionKeys = [
	"build",
	"height",
	"legs",
	"arms",
	"shoulders",
	"head",
] as const;
export type Proportions = Record<(typeof proportionKeys)[number], number>;

const along = (node: TransformNode) => {
	// A bone runs toward its first child joint: that is its length axis in its own space.
	const child = node.getChildTransformNodes(true)[0];
	if (!child) return 1;
	const p = child.position;
	const a = [Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)];
	return a.indexOf(Math.max(...a));
};

/**
 * Bends a rigged generated figure to new proportions by scaling its joints.
 * The clips animate rotations and the hips only, so the joint scale survives playback.
 * Returns the vertical shift that keeps the feet on the ground, to add to the figure's root.
 */
export function proportionFigure(
	root: TransformNode,
	groups: readonly AnimationGroup[],
	values: Proportions,
) {
	const nodes = new Map(
		root
			.getDescendants(false)
			.map((node) => [node.name, node as TransformNode]),
	);
	const joint = (name: string) => nodes.get(name);
	if (!joint("thigh.L") || !joint("upperarm.L") || !joint("head"))
		return undefined;
	// Sampled exports also key a constant scale on every joint; drop it so the sliders hold.
	for (const group of groups)
		for (const target of [...group.targetedAnimations])
			if (target.animation.targetProperty === "scaling")
				group.removeTargetedAnimation(target.animation);
	const stretch = (
		name: string,
		ratio: number,
		axes: "length" | "across" | "all",
	) => {
		const node = joint(name);
		if (!node) return;
		const axis = along(node);
		const s = [1, 1, 1].map((_, i) =>
			axes === "all" || (axes === "length") === (i === axis) ? ratio : 1,
		);
		node.scaling.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
	};
	const feet = () => {
		root.computeWorldMatrix(true);
		for (const node of nodes.values()) node.computeWorldMatrix(true);
		return Math.min(
			...["foot.L", "foot.R"].map(
				(name) => joint(name)?.getAbsolutePosition().y ?? 0,
			),
		);
	};
	const before = feet();
	for (const side of ["L", "R"]) {
		stretch(`thigh.${side}`, values.legs, "length");
		stretch(`upperarm.${side}`, values.arms, "length");
	}
	stretch("chest", values.shoulders, "across");
	// Children inherit the chest's scale: undo it at the neck so shoulders never resize the head. The neck rests
	// unrotated in the chest's frame, so the inverse matches axis for axis.
	const chest = joint("chest");
	const neck = joint("neck");
	if (chest && neck)
		neck.scaling.set(
			1 / chest.scaling.x,
			1 / chest.scaling.y,
			1 / chest.scaling.z,
		);
	stretch("head", values.head, "all");
	// Build blends the body and every garment between its lean and heavy shape keys.
	for (const mesh of root.getChildMeshes(false) as AbstractMesh[]) {
		const targets = mesh.morphTargetManager;
		if (!targets) continue;
		for (let i = 0; i < targets.numTargets; i++) {
			const target = targets.getTarget(i);
			if (target.name === "lean") target.influence = Math.max(0, -values.build);
			if (target.name === "heavy") target.influence = Math.max(0, values.build);
		}
	}
	root.scaling.copyFrom(new Vector3(1, 1, 1).scale(values.height));
	return before - feet();
}
