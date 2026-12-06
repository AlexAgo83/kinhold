import {
	Matrix,
	Quaternion,
	Vector3,
} from "@babylonjs/core/Maths/math.vector.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";

type Height = (x: number, z: number) => number;
const point = (node: TransformNode) =>
	node.computeWorldMatrix(true).getTranslation();
const clamp = (n: number, min: number, max: number) =>
	Math.max(min, Math.min(max, n));

// Rotate in the joint's parent space. This also accounts for the nonuniform
// bone scale applied by the creator's leg-length slider.
function aim(joint: TransformNode, from: Vector3, to: Vector3) {
	const parent = joint.parent as TransformNode;
	const inverse = Matrix.Invert(parent.computeWorldMatrix(true));
	const a = Vector3.TransformNormal(from, inverse).normalize();
	const b = Vector3.TransformNormal(to, inverse).normalize();
	if (a.lengthSquared() < 0.5 || b.lengthSquared() < 0.5) return;
	const turn = Quaternion.FromUnitVectorsToRef(a, b, new Quaternion());
	const rotation = joint.rotationQuaternion;
	if (rotation) turn.multiplyToRef(rotation, rotation);
}

function terrainNormal(height: Height, x: number, z: number) {
	const step = 0.09;
	return new Vector3(
		height(x - step, z) - height(x + step, z),
		2 * step,
		height(x, z - step) - height(x, z + step),
	).normalize();
}

function solveLeg(
	thigh: TransformNode,
	shin: TransformNode,
	ankle: TransformNode,
	goal: Vector3,
	forward: Vector3,
) {
	const hip = point(thigh);
	const knee = point(shin);
	const current = point(ankle);
	const axis = goal.subtract(hip);
	const upper = Vector3.Distance(hip, knee);
	const lower = Vector3.Distance(knee, current);
	const reach = clamp(
		axis.length(),
		Math.abs(upper - lower) + 0.001,
		upper + lower - 0.001,
	);
	axis.normalize();
	// The animated knee gives the plane for the bend. Very straight legs
	// use the character's forward direction so the knee never flips backward.
	const bend = knee.subtract(hip);
	bend.subtractInPlace(axis.scale(Vector3.Dot(bend, axis)));
	if (bend.lengthSquared() < 0.0001)
		bend
			.copyFrom(forward)
			.subtractInPlace(axis.scale(Vector3.Dot(forward, axis)));
	bend.normalize();
	const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
	const desiredKnee = hip
		.add(axis.scale(along))
		.addInPlace(
			bend.scale(Math.sqrt(Math.max(0, upper * upper - along * along))),
		);
	aim(thigh, knee.subtract(hip), desiredKnee.subtract(hip));
	const movedKnee = point(shin);
	aim(shin, point(ankle).subtract(movedKnee), goal.subtract(movedKnee));
}

/**
 * Keep a standing figure's soles level: stretch the leg whose sole sits higher until it meets
 * the other, leaving the foot's own angle. Legs of a resized figure bend unequally in a pose,
 * so changing their length lifts one foot. `soles` gives the lowest sole height on the -x and
 * +x sides of the drawn figure.
 */
export function figureFeetLevel(root: TransformNode) {
	const find = (name: string) =>
		root.getChildTransformNodes().find((node) => node.name === name);
	const legs = (["L", "R"] as const).map((side) => ({
		thigh: find(`thigh.${side}`),
		shin: find(`shin.${side}`),
		ankle: find(`foot.${side}`),
	}));
	// A held pose is not resampled between calls: undo the last stretch before measuring again.
	let last: { joint: TransformNode; before: Quaternion; after: Quaternion }[] =
		[];
	return (soles: () => readonly [number, number]) => {
		for (const { joint, before, after } of last)
			if (joint.rotationQuaternion?.equalsWithEpsilon(after, 1e-6))
				joint.rotationQuaternion.copyFrom(before);
		last = [];
		const [left, right] = legs;
		if (!left || !right) return;
		const joints = [left.thigh, left.shin, right.thigh, right.shin].filter(
			(joint) => joint !== undefined,
		);
		const before = joints.map((joint) => joint.rotationQuaternion?.clone());
		const forward = root.getDirection(Vector3.Forward()).normalize();
		// The foot turns with the shin, so its sole moves less than the ankle: measure again.
		for (let pass = 0; pass < 3; pass++) {
			const [minus, plus] = soles();
			if (!Number.isFinite(minus) || !Number.isFinite(plus)) return;
			const sole = (ankle: TransformNode) =>
				point(ankle).x < point(root).x ? minus : plus;
			if (!left.ankle || !right.ankle) return;
			const drop = sole(left.ankle) - sole(right.ankle);
			const [high, low] = drop > 0 ? [left, right] : [right, left];
			if (
				Math.abs(drop) < 0.0005 ||
				!high.thigh ||
				!high.shin ||
				!high.ankle ||
				!low.ankle
			)
				break;
			const goal = point(high.ankle);
			goal.y -= Math.abs(drop);
			solveLeg(high.thigh, high.shin, high.ankle, goal, forward);
			// A leg already straight cannot reach further: bend the other one by what is left.
			const rest = point(high.ankle).y - goal.y;
			if (rest > 0.0005 && low.thigh && low.shin) {
				const lift = point(low.ankle);
				lift.y += rest;
				solveLeg(low.thigh, low.shin, low.ankle, lift, forward);
			}
		}
		last = joints.flatMap((joint, i) => {
			const rotation = joint.rotationQuaternion;
			const start = before[i];
			return rotation && start
				? [{ joint, before: start, after: rotation.clone() }]
				: [];
		});
	};
}

/**
 * Share of the Walk and Run cycles each sole rests on the ground, measured on the Quaternius clips
 * (ankle within 2 cm of its lowest point). The cycles are not symmetric, so each side has its own.
 */
const stanceWindows: Record<
	string,
	Record<"L" | "R", readonly [number, number]>
> = {
	Walk: { L: [0.965, 0.3], R: [0.465, 0.695] },
	Run: { L: [0.995, 0.06], R: [0.5, 0.56] },
};

/** Whether a cycle phase lies in a window that may wrap past the end of the cycle. */
export function within(phase: number, [start, end]: readonly [number, number]) {
	return start <= end
		? phase >= start && phase <= end
		: phase >= start || phase <= end;
}

export function figureGrounding(root: TransformNode, bootRise: number) {
	const find = (name: string) =>
		root.getChildTransformNodes().find((node) => node.name === name);
	const hips = find("hips");
	if (!hips) return;
	const legs = (["L", "R"] as const).flatMap((side) => {
		const thigh = find(`thigh.${side}`);
		const shin = find(`shin.${side}`);
		const ankle = find(`foot.${side}`);
		if (
			!thigh?.rotationQuaternion ||
			!shin?.rotationQuaternion ||
			!ankle?.rotationQuaternion
		)
			return [];
		const inverse = Matrix.Invert(ankle.computeWorldMatrix(true));
		// The bind pose stands on the bare sole. Worn soles use the boot mesh's measured rise.
		const ankleHeight = point(ankle).y - point(root).y;
		return [
			{
				side,
				thigh,
				shin,
				ankle,
				up: Vector3.TransformNormal(Vector3.Up(), inverse).normalize(),
				height: ankleHeight,
				sole: Vector3.TransformNormal(new Vector3(0, -ankleHeight, 0), inverse),
				bootSole: Vector3.TransformNormal(
					new Vector3(0, bootRise - ankleHeight, 0),
					inverse,
				),
				bind: ankle.rotationQuaternion.clone(),
				plant: undefined as Vector3 | undefined,
			},
		];
	});
	if (legs.length !== 2) return;

	const joints = legs.flatMap(({ thigh, shin, ankle }) => [thigh, shin, ankle]);
	const rotations = joints.map(() => new Quaternion());
	const hipPosition = new Vector3();
	let adjusted = false;
	let lastGait: string | undefined;
	let lastForward: Vector3 | undefined;
	let drop = 0;
	let lastSolve: number | undefined;
	return {
		restore() {
			if (!adjusted) return;
			hips.position.copyFrom(hipPosition);
			for (const [i, joint] of joints.entries()) {
				const rotation = rotations[i];
				if (rotation) joint.rotationQuaternion?.copyFrom(rotation);
			}
			adjusted = false;
		},
		release() {
			for (const leg of legs) leg.plant = undefined;
		},
		/** Where each sole is against the terrain, without moving the legs: signed lift, negative when sunk. */
		measure(height: Height, boots: boolean) {
			return () =>
				legs.map((leg) => {
					const actual = Vector3.TransformCoordinates(
						boots ? leg.bootSole : leg.sole,
						leg.ankle.computeWorldMatrix(true),
					);
					const ground = height(actual.x, actual.z);
					return {
						side: leg.side,
						planted: false,
						height: ground,
						error: Math.abs(actual.y - ground),
						lift: actual.y - ground,
					};
				});
		},
		solve(
			height: Height,
			gait: string | undefined,
			phase: number,
			blending: boolean,
			boots: boolean,
		) {
			const forward = root.getDirection(Vector3.Forward()).normalize();
			if (
				lastGait !== gait ||
				blending ||
				(lastForward && Vector3.Dot(lastForward, forward) < 0.7)
			)
				this.release();
			lastGait = gait;
			lastForward = forward;
			hipPosition.copyFrom(hips.position);
			for (const [i, joint] of joints.entries()) {
				const rotation = joint.rotationQuaternion;
				if (rotation) rotations[i]?.copyFrom(rotation);
			}
			adjusted = true;
			const floor = point(root).y;
			const feet = legs.map((leg) => {
				const a = point(leg.ankle);
				const window = gait ? stanceWindows[gait]?.[leg.side] : undefined;
				const stance = window ? within(phase, window) : !gait;
				const planted = Boolean(gait && stance && !blending);
				const soleOffset = boots ? leg.bootSole : leg.sole;
				const animatedSole = Vector3.TransformCoordinates(
					soleOffset,
					leg.ankle.getWorldMatrix(),
				);
				if (planted) leg.plant ??= animatedSole.clone();
				else leg.plant = undefined;
				const { x, z } = leg.plant ?? animatedSole;
				const ground = height(x, z);
				const normal = terrainNormal(height, x, z);
				// Keep the clip's own lift above its floor and carry it onto the terrain under the foot:
				// the run lands on the forefoot with the ankle raised, so pinning it to the ground bent the leg.
				const lift = Math.max(
					0,
					animatedSole.y - floor - (boots ? bootRise : 0),
				);
				const sole = new Vector3(x, ground + lift, z);
				const target = sole.add(
					normal.scale(leg.height - (boots ? bootRise : 0)),
				);
				return { leg, a, stance, planted, soleOffset, target, normal };
			});

			// Lower the hips for the foot with the largest gap, and leave the
			// original lift on the swing foot.
			const requiredDrop = feet
				.filter(({ stance }) => stance)
				.map(({ leg, a, target }) => {
					const hip = point(leg.thigh);
					const knee = point(leg.shin);
					const reach =
						Vector3.Distance(hip, knee) + Vector3.Distance(knee, a) - 0.004;
					const horizontal = Math.hypot(target.x - hip.x, target.z - hip.z);
					const reachableY =
						target.y +
						Math.sqrt(Math.max(0, reach * reach - horizontal * horizontal));
					return Math.min(target.y - a.y, reachableY - hip.y);
				});
			const now = performance.now();
			drop = easeHipDrop(
				drop,
				requiredDrop.length
					? Math.max(-0.22, Math.min(0, ...requiredDrop))
					: drop,
				lastSolve === undefined ? 0 : now - lastSolve,
			);
			lastSolve = now;
			const hipParent = hips.parent as TransformNode;
			hips.position.addInPlace(
				Vector3.TransformNormal(
					new Vector3(0, drop, 0),
					Matrix.Invert(hipParent.computeWorldMatrix(true)),
				),
			);
			for (const { leg, target, stance, normal } of feet) {
				if (!stance && drop === 0) continue;
				solveLeg(leg.thigh, leg.shin, leg.ankle, target, forward);
				// Start at the bind foot pitch, then align its up axis to the sampled slope.
				if (!stance || !leg.ankle.rotationQuaternion) continue;
				const animated = leg.ankle.rotationQuaternion;
				const bindUp = leg.up.rotateByQuaternionToRef(leg.bind, new Vector3());
				const parent = leg.ankle.parent as TransformNode;
				const localNormal = Vector3.TransformNormal(
					normal,
					Matrix.Invert(parent.computeWorldMatrix(true)),
				).normalize();
				const align = Quaternion.FromUnitVectorsToRef(
					bindUp,
					localNormal,
					new Quaternion(),
				);
				align.multiplyToRef(leg.bind, animated);
			}
			return () =>
				feet.map(({ leg, planted, soleOffset }) => {
					const actual = Vector3.TransformCoordinates(
						soleOffset,
						leg.ankle.computeWorldMatrix(true),
					);
					return {
						side: leg.side,
						planted,
						height: height(actual.x, actual.z),
						error: Math.abs(actual.y - height(actual.x, actual.z)),
					};
				});
		},
	};
}

/**
 * Hips drop at once so a stance foot always reaches the ground, and rise back over about
 * 80 ms. Without the ease the body popped up whenever the stance foot changed, and during a
 * run's flight phase, when no foot is in stance and the target is held.
 */
export function easeHipDrop(current: number, target: number, ms: number) {
	if (target <= current || ms <= 0) return target;
	return current + (target - current) * (1 - Math.exp(-Math.min(ms, 100) / 80));
}
