import { Animation } from "@babylonjs/core/Animations/animation.js";
import { AnimationGroup } from "@babylonjs/core/Animations/animationGroup.js";
import { Quaternion, type Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";

/** Seconds into GetUp (lying to standing) where the hips are still on the ground and the knees drawn up. */
const sitFrom = 0.4;
/** Height of the hip joint above the ground when sitting, in the rig's units (standing, about 0.91). */
const seatHeight = 0.13;

/** Where each move to or from the ground starts in GetUp, in seconds; sitting and lying down play it backwards. */
export const groundMoves = {
	sitDown: { from: sitFrom, backwards: true },
	lieDown: { from: 0, backwards: true },
	sitUp: { from: sitFrom, backwards: false },
} as const;
/** Poses with the body on the ground or on its way there: no feet to plant, and crossfaded in and out. */
export const onGround: ReadonlySet<string> = new Set([
	"sit",
	"lie",
	...Object.keys(groundMoves),
]);
/** Bodies without the generated clips stand through the ground poses. */
export const standingIn = {
	lie: "Idle",
	sitDown: "Idle",
	lieDown: "Idle",
	sitUp: "Idle",
} as const;

type JointPose = { position?: Vector3; rotation?: Quaternion };

/** Each joint's local pose in `group`, `seconds` from its start. */
function sample(group: AnimationGroup, seconds: number) {
	const pose = new Map<TransformNode, JointPose>();
	for (const { target, animation } of group.targetedAnimations) {
		const node = target as TransformNode;
		const joint = pose.get(node) ?? {};
		const value = animation.evaluate(
			group.from + seconds * animation.framePerSecond,
		);
		if (animation.targetProperty === "position") joint.position = value.clone();
		else if (animation.targetProperty === "rotationQuaternion")
			joint.rotation = value.clone();
		pose.set(node, joint);
	}
	return pose;
}

/** A looping group that holds one pose, so the clip player can crossfade into it like any clip. */
function hold(name: string, pose: Map<TransformNode, JointPose>, scene: Scene) {
	const group = new AnimationGroup(name, scene);
	for (const [node, joint] of pose)
		for (const [property, value] of [
			["position", joint.position],
			["rotationQuaternion", joint.rotation],
		] as const) {
			if (!value) continue;
			const animation = new Animation(
				`${name}-${node.name}-${property}`,
				property,
				60,
				property === "position"
					? Animation.ANIMATIONTYPE_VECTOR3
					: Animation.ANIMATIONTYPE_QUATERNION,
				Animation.ANIMATIONLOOPMODE_CYCLE,
			);
			animation.setKeys([
				{ frame: 0, value },
				{ frame: 60, value },
			]);
			group.addTargetedAnimation(animation, node);
		}
	group.normalize(0, 60);
	return group;
}

/**
 * Builds the poses on the ground from the figure's own clips: lying is GetUp's first frame; sitting takes the
 * legs from GetUp where the knees are drawn up on the ground, and the straight back, arms and head from the
 * chair Sit clip, with the thighs turned back so they keep their angle under the upright hips.
 */
export function groundPoses(
	getUp: AnimationGroup,
	chairSit: AnimationGroup,
	scene: Scene,
) {
	const floor = sample(getUp, sitFrom);
	const upright = sample(chairSit, 0);
	const hips = [...floor.keys()].find(({ name }) => name === "hips");
	const fromHips = floor.get(hips as TransformNode)?.rotation;
	const toHips = upright.get(hips as TransformNode)?.rotation;
	const seated = new Map(upright);
	if (hips && fromHips && toHips) {
		const turn = Quaternion.Inverse(toHips).multiply(fromHips);
		for (const [node, joint] of floor) {
			const thigh = node.name.startsWith("thigh.");
			if (!thigh && !leg(node)) continue;
			seated.set(node, {
				position: joint.position,
				rotation: thigh
					? turn.multiply(joint.rotation as Quaternion)
					: joint.rotation,
			});
		}
		const position = floor.get(hips)?.position?.clone();
		if (position) {
			position.z = seatHeight;
			seated.set(hips, { position, rotation: toHips });
		}
	}
	return {
		sit: hold("GroundSit", seated, scene),
		lie: hold("GroundLie", sample(getUp, 0), scene),
	};
}

/** Whether a joint hangs below a thigh: shin, foot and toes. */
const leg = (node: TransformNode) => {
	for (let at = node.parent; at; at = at.parent)
		if (at.name.startsWith("thigh.")) return true;
	return false;
};
