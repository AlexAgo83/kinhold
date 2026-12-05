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

/** How much thicker a limb or the waist gets at full build, and thinner at full lean. */
const GIRTH = 0.15;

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
	// The shoulder slider moves the upper arms out along their clavicles from their rest offset.
	const arms = new Map(
		["upperarm.L", "upperarm.R"].flatMap((name) => {
			const node = joint(name);
			return node ? [[node, node.position.clone()] as const] : [];
		}),
	);
	// Sampled exports key a constant scale (and the arms' offset) on each joint. A running group
	// retains those animations even if they are removed from its target list.
	for (const group of groups)
		for (const target of [...group.targetedAnimations])
			if (
				target.animation.targetProperty === "scaling" ||
				(target.animation.targetProperty === "position" &&
					arms.has(target.target))
			)
				group.removeTargetedAnimation(target.animation);
	/** Scale a bone by `length` along its length axis and `girth` across it; children inherit both. */
	const shape = (name: string, length: number, girth = 1) => {
		const node = joint(name);
		if (!node) return;
		const axis = along(node);
		const s = [0, 1, 2].map((i) => (i === axis ? length : girth));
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
	let shoulderWide = 0;
	function apply(values: Proportions, scale = 1) {
		const girth = 1 + GIRTH * values.build;
		for (const side of ["L", "R"]) {
			shape(`thigh.${side}`, values.legs, girth);
			shape(`upperarm.${side}`, values.arms, girth);
		}
		// Scaling the clavicle would shrink the arm with it: move the arm instead and keep its size.
		for (const [node, rest] of arms)
			node.position.copyFrom(rest).scaleInPlace(values.shoulders);
		// Build thickens the waist; the chest above takes the inverse so the ribcage, arms and head keep their size.
		shape("spine_02", 1, girth);
		shape("chest", 1, 1 / girth);
		shape("head", values.head, values.head);
		shoulderWide = Math.max(0, (values.shoulders - 1) / (1.3 - 1));
		root.scaling.setAll(values.height * scale);
	}
	return {
		apply,
		ankleHeight,
		/** How far the shoulders sit toward their widest setting, from 0 to 1. */
		get shoulderWide() {
			return shoulderWide;
		},
	};
}
