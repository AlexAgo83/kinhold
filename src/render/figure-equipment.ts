import {
	Matrix,
	Quaternion,
	Vector3,
} from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";

/** Hand-tuned placement of a prop on its bone, in centimetres and degrees around the figure's own axes. */
export type Fitting = {
	visible: boolean;
	up: number;
	forward: number;
	side: number;
	tilt: number;
	lean: number;
	turn: number;
	size: number;
};

type Prop = {
	node: TransformNode;
	position: Vector3;
	rotation: Quaternion;
	scaling: Vector3;
	metres: number;
};

/** Equipment exported as `prop-*` nodes parented to bones, with their exported placement kept as the zero point. */
export function propNodes(root: TransformNode | undefined, metres = 1) {
	const props = new Map<string, Prop>();
	for (const node of root?.getDescendants(false) ?? []) {
		const t = node as TransformNode;
		if (!t.name.startsWith("prop-") || t.parent?.name.startsWith("prop-"))
			continue;
		props.set(t.name, {
			node: t,
			position: t.position.clone(),
			rotation:
				t.rotationQuaternion?.clone() ?? Quaternion.FromEulerVector(t.rotation),
			scaling: t.scaling.clone(),
			metres,
		});
	}
	return props;
}

const rad = Math.PI / 180;

/**
 * Moves a prop by world-axis offsets (figure facing +Z, up +Y) converted into its bone's space.
 * Tune with the figure still: the conversion uses the bone's current pose.
 */
export function fitProp(prop: Prop, fitting: Fitting) {
	const { node } = prop;
	node.setEnabled(fitting.visible);
	const parent = node.parent as TransformNode | null;
	if (!parent) return;
	parent.computeWorldMatrix(true);
	const world = parent.getWorldMatrix();
	const scale = new Vector3();
	const turn = new Quaternion();
	world.decompose(scale, turn);
	const unit = 0.01 / prop.metres;
	const offset = Vector3.TransformNormal(
		new Vector3(fitting.side, fitting.up, fitting.forward).scale(unit),
		world.clone().invert(),
	);
	node.position.copyFrom(prop.position.add(offset));
	// Row-vector matrices: local' = local * parent * R * parent⁻¹, so R turns the prop about world axes.
	const parentTurn = new Matrix();
	turn.toRotationMatrix(parentTurn);
	const base = new Matrix();
	prop.rotation.toRotationMatrix(base);
	const spin = Matrix.RotationYawPitchRoll(
		fitting.turn * rad,
		fitting.tilt * rad,
		fitting.lean * rad,
	);
	const local = base
		.multiply(parentTurn)
		.multiply(spin)
		.multiply(parentTurn.clone().transpose());
	node.rotationQuaternion = Quaternion.FromRotationMatrix(local);
	node.scaling.copyFrom(prop.scaling.scale(fitting.size));
}

/** Garments (`garment-*`), heads (`head-*`), hairstyles (`hair-*`) and the skin pieces they cover (`skin-<covers>`). */
export function outfitNodes(root: TransformNode | undefined) {
	const garments = new Map<string, TransformNode>();
	const heads = new Map<string, TransformNode>();
	const hairs = new Map<string, TransformNode>();
	const beards = new Map<string, TransformNode>();
	const skins: { node: TransformNode; under: string[] }[] = [];
	for (const node of root?.getDescendants(false) ?? []) {
		const t = node as TransformNode;
		const parentName = t.parent?.name ?? "";
		if (t.name.startsWith("garment-") && !parentName.startsWith("garment-"))
			garments.set(t.name.slice(8), t);
		else if (t.name.startsWith("head-") && !parentName.startsWith("head-"))
			heads.set(t.name.slice(5), t);
		else if (t.name.startsWith("hair-") && !parentName.startsWith("hair-"))
			hairs.set(t.name.slice(5), t);
		else if (t.name.startsWith("beard-") && !parentName.startsWith("beard-"))
			beards.set(t.name.slice(6), t);
		else if (t.name.startsWith("skin-") && !parentName.startsWith("skin-"))
			skins.push({ node: t, under: t.name.slice(5).split("+") });
	}
	return { garments, heads, hairs, beards, skins };
}

/**
 * Shows the worn outfit and hides the skin panels enclosed by its shells.
 * A swappable head replaces the body’s own head.
 */
export function wear(
	outfit: ReturnType<typeof outfitNodes>,
	worn: ReadonlySet<string>,
	head?: string,
	hair?: string,
	beard?: string,
) {
	for (const [name, node] of outfit.garments) {
		// `shirt@tunic` is the part of the shirt the tunic covers.
		const [garment = name, cover] = name.split("@");
		node.setEnabled(worn.has(garment) && !(cover && worn.has(cover)));
	}
	for (const [name, node] of outfit.heads) node.setEnabled(name === head);
	for (const [name, node] of outfit.hairs)
		node.setEnabled(name === hair && !worn.has("hood"));
	for (const [name, node] of outfit.beards) node.setEnabled(name === beard);
	// Hair and beards are built on face-a; each carries a shape key per other face that fits it to that skull.
	for (const node of [...outfit.hairs.values(), ...outfit.beards.values()])
		for (const mesh of [node, ...node.getChildMeshes(false)]) {
			const targets = (mesh as Partial<AbstractMesh>).morphTargetManager;
			for (let i = 0; i < (targets?.numTargets ?? 0); i++) {
				const target = targets?.getTarget(i);
				if (target) target.influence = target.name === head ? 1 : 0;
			}
		}
	for (const { node, under } of outfit.skins)
		node.setEnabled(
			!under.some((name) =>
				name === "head"
					? Boolean(head && outfit.heads.has(head))
					: worn.has(name),
			),
		);
}

/**
 * Bakes the chosen face's fit into the worn hair and beard and drops every hair and beard shape key, for
 * figures that keep their face: live morph targets on each spawned figure slow the scene down.
 */
export function bakeHairFit(outfit: ReturnType<typeof outfitNodes>) {
	for (const node of [...outfit.hairs.values(), ...outfit.beards.values()])
		for (const mesh of [node, ...node.getChildMeshes(false)]) {
			if (!(mesh instanceof Mesh) || !mesh.morphTargetManager) continue;
			const targets = mesh.morphTargetManager;
			for (let i = 0; i < targets.numTargets; i++) {
				const target = targets.getTarget(i);
				const positions = target.influence === 1 && target.getPositions();
				if (positions && node.isEnabled(false)) {
					// Clones share their geometry with the source: give this figure its own before writing it.
					mesh.makeGeometryUnique();
					mesh.setVerticesData("position", positions);
				}
			}
			mesh.morphTargetManager = null;
		}
}

/** Skin and hair tones, as multipliers of the generated textures (index 1 and 2 keep them as made). */
const skinTones = [
	[1.12, 1.08, 1.02],
	[1, 1, 1],
	[0.9, 0.82, 0.74],
	[0.78, 0.66, 0.55],
	[0.6, 0.48, 0.38],
	[0.42, 0.32, 0.26],
] as const;
const hairTones = [
	[0.35, 0.33, 0.32],
	[0.8, 0.75, 0.72],
	[1, 1, 1],
	[1.5, 0.95, 0.65],
	[2.2, 1.85, 1.25],
	[1.9, 1.85, 1.8],
] as const;

/**
 * Tints a figure's skin (body pieces and faces) and its hair and beard. The figure must own its
 * materials (spawned with cloned materials), or every person sharing them changes too.
 */
export function tintFigure(root: TransformNode, skin: number, hair: number) {
	const skinTone = skinTones[skin] ?? skinTones[1];
	const hairTone = hairTones[hair] ?? hairTones[2];
	for (const mesh of root.getChildMeshes(false)) {
		let node: { name: string; parent: unknown } | null = mesh;
		let tone: readonly number[] | undefined;
		while (node && !tone) {
			if (node.name === "skin" || /^(skin|head)-/.test(node.name))
				tone = skinTone;
			else if (/^(hair|beard)-/.test(node.name)) tone = hairTone;
			node = node.parent as typeof node;
		}
		const material = mesh.material as {
			albedoColor?: { set(r: number, g: number, b: number): void };
		} | null;
		if (tone && material?.albedoColor)
			material.albedoColor.set(tone[0] ?? 1, tone[1] ?? 1, tone[2] ?? 1);
	}
}
