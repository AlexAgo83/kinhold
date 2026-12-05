import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup.js";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";

type JointSample = {
	node: TransformNode;
	position?: Vector3;
	rotation?: Quaternion;
};

export function figureClips() {
	let current: AnimationGroup | undefined;
	let cursor = 0;
	let rate = 0;
	let blend = 1;
	let outgoing: JointSample[] = [];
	let previous:
		| { group: AnimationGroup; cursor: number; rate: number }
		| undefined;

	function finishFade() {
		previous?.group.stop();
		previous = undefined;
		outgoing = [];
		blend = 1;
	}

	return {
		get blending() {
			return blend < 1;
		},
		select(next: AnimationGroup | undefined, crossFade: boolean) {
			if (next === current) return;
			const interrupted = blend < 1;
			finishFade();
			if (current && next && crossFade) {
				// With repeated changes, blend from the composite pose already on screen.
				outgoing = next.targetedAnimations.flatMap<JointSample>(
					({ target, animation }) => {
						const node = target as TransformNode;
						if (animation.targetProperty === "position" && node.position)
							return [{ node, position: node.position.clone() }];
						if (
							animation.targetProperty === "rotationQuaternion" &&
							node.rotationQuaternion
						)
							return [{ node, rotation: node.rotationQuaternion.clone() }];
						return [];
					},
				);
				if (outgoing.length) {
					blend = 0;
					if (!interrupted) previous = { group: current, cursor, rate };
				}
			}
			if (!previous) current?.stop();
			current = next;
			cursor = current?.from ?? 0;
			rate = 0;
			current?.start(true).pause();
		},
		sample(frame: number, elapsed: number, immediate = false) {
			if (!current) return;
			const span = current.to - current.from;
			if (elapsed > 0) rate = ((frame - cursor + span) % span) / elapsed;
			cursor = frame;
			if (immediate) finishFade();
			if (previous && elapsed > 0) {
				const { from, to } = previous.group;
				previous.cursor =
					from +
					((previous.cursor - from + previous.rate * elapsed) % (to - from));
				previous.group.goToFrame(previous.cursor);
				for (const { node, position, rotation } of outgoing) {
					position?.copyFrom(node.position);
					if (node.rotationQuaternion)
						rotation?.copyFrom(node.rotationQuaternion);
				}
			}
			current.goToFrame(frame);
			if (blend >= 1) return;
			blend = Math.min(1, blend + elapsed / 250);
			if (blend === 1) {
				finishFade();
				return;
			}
			const weight = blend * blend * (3 - 2 * blend);
			for (const { node, position, rotation } of outgoing) {
				if (position)
					Vector3.LerpToRef(position, node.position, weight, node.position);
				if (rotation && node.rotationQuaternion)
					Quaternion.SlerpToRef(
						rotation,
						node.rotationQuaternion,
						weight,
						node.rotationQuaternion,
					);
			}
		},
	};
}

export const locomotion = (name: string | undefined) =>
	name === "Walk" || name === "Run";

// Ankle travel per cycle, in the exported rig's units.
export const gaitStride = (name: string) => (name === "Run" ? 1.337 : 0.658);
