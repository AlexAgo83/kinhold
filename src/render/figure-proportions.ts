import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup.js";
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

/** Prepare the generated rig before starting any animation group. */
export function figureProportions(
	root: TransformNode,
	groups: readonly AnimationGroup[],
) {
	const nodes = new Map(
		root
			.getDescendants(false)
			.map((node) => [node.name, node as TransformNode]),
	);
	const joint = (name: string) => nodes.get(name);
	if (!joint("thigh.L") || !joint("upperarm.L") || !joint("head"))
		return undefined;
	// Sampled exports key a constant scale on each joint. A running group
	// retains those animations even if they are removed from its target list.
	for (const group of groups)
		for (const target of [...group.targetedAnimations])
			if (target.animation.targetProperty === "scaling")
				group.removeTargetedAnimation(target.animation);
	const stretch = (name: string, ratio: number, axes: "length" | "all") => {
		const node = joint(name);
		if (!node) return;
		const axis = along(node);
		const s = [1, 1, 1].map((_, i) =>
			axes === "all" || i === axis ? ratio : 1,
		);
		node.scaling.set(s[0] ?? 1, s[1] ?? 1, s[2] ?? 1);
	};
	function ankleHeight() {
		root.computeWorldMatrix(true);
		for (const node of nodes.values()) node.computeWorldMatrix(true);
		return Math.min(
			...["foot.L", "foot.R"].map(
				(name) => joint(name)?.getAbsolutePosition().y ?? 0,
			),
		);
	}
	const meshes = root.getChildMeshes(false);
	function apply(values: Proportions, scale = 1) {
		for (const side of ["L", "R"]) {
			stretch(`thigh.${side}`, values.legs, "length");
			stretch(`upperarm.${side}`, values.arms, "length");
		}
		stretch("head", values.head, "all");
		// Build and shoulders blend the body and every garment between shape keys made in Blender: the shoulder keys
		// widen the chest from 0.75 to 1.3 while the neck and arms keep their size, which no bone scale can do.
		for (const mesh of meshes) {
			const targets = mesh.morphTargetManager;
			if (!targets) continue;
			for (let i = 0; i < targets.numTargets; i++) {
				const target = targets.getTarget(i);
				if (target.name === "lean")
					target.influence = Math.max(0, -values.build);
				if (target.name === "heavy")
					target.influence = Math.max(0, values.build);
				if (target.name === "shoulders-narrow")
					target.influence = Math.max(0, (1 - values.shoulders) / 0.25);
				if (target.name === "shoulders-wide")
					target.influence = Math.max(0, (values.shoulders - 1) / (1.3 - 1));
			}
		}
		root.scaling.setAll(values.height * scale);
	}
	return { apply, ankleHeight };
}
