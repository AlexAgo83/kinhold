import {
	Matrix,
	Quaternion,
	Vector3,
} from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { type FaceShape, shapeFace } from "./face-shape";
import { hairMultiplier, tintEyes } from "./figure-colours";

/**
 * Whether a mesh is part of the figure rather than an item it carries: the item models sit at the
 * origin and the helmet above the head, so they stay out of the bounds that scale and ground it.
 */
export function figureBody(mesh: AbstractMesh) {
	for (
		let node: { name: string; parent: unknown } | null = mesh;
		node;
		node = node.parent as typeof node
	)
		if (/^(item-|gear-|garment-(helmet|pack))/.test(node.name)) return false;
	return true;
}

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

/** Where each hand's weapon, and the tool, hang while sheathed, and the hand that draws it. */
const sheaths: Readonly<Record<string, string>> = {
	rightHand: "hip.L",
	leftHand: "hip.R",
	tool: "belt",
};
const hands: Readonly<Record<string, string>> = {
	rightHand: "hand.R",
	leftHand: "hand.L",
};

/**
 * Garments (`garment-*`), heads (`head-*`), hairstyles (`hair-*`), the skin pieces they cover
 * (`skin-<covers>`), carried weapons (`gear-*`) and the ground-only
 * item models (`item-*`).
 */
export function outfitNodes(root: TransformNode | undefined) {
	/** `gear-<kind>@<place>`, `gear-<kind>-hilt@<place>` and `gear-<kind>-blade@<hand>`, by the part after `gear-`. */
	const gear = new Map<string, TransformNode>();
	const items: TransformNode[] = [];
	/** The weapons carried (`<kind>:<slot>`) and the hand slots whose blade is drawn. */
	const carried = { worn: new Set<string>(), drawn: new Set<string>() };
	const garments = new Map<string, TransformNode>();
	const heads = new Map<string, TransformNode>();
	const hairs = new Map<string, TransformNode>();
	const beards = new Map<string, TransformNode>();
	const skins: { node: TransformNode; under: string[] }[] = [];
	/** The eyes and the scalp around the face patch, which face settings move and keep still. */
	let eyes: TransformNode | undefined;
	let scalp: TransformNode | undefined;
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
		else if (t.name.startsWith("gear-") && !parentName.startsWith("gear-"))
			gear.set(t.name.slice(5), t);
		else if (t.name.startsWith("item-") && !parentName.startsWith("item-"))
			items.push(t);
		else if (t.name === "eyes") eyes = t;
		else if (t.name === "skin") scalp = t;
	}
	return {
		garments,
		heads,
		hairs,
		beards,
		skins,
		gear,
		items,
		carried,
		eyes,
		scalp,
	};
}

/** Shows each carried weapon sheathed at its place, or its blade in the hand that drew it. */
function showGear(outfit: ReturnType<typeof outfitNodes>) {
	const { worn, drawn } = outfit.carried;
	const shown = new Set<string>();
	for (const entry of worn) {
		const [kind = "", slot = ""] = entry.split(":");
		const place = sheaths[slot];
		if (!place) continue;
		shown.add(`${kind}@${place}`);
		const hand = hands[slot];
		if (hand && drawn.has(slot)) shown.add(`${kind}-blade@${hand}`);
		else shown.add(`${kind}-hilt@${place}`);
	}
	for (const [name, node] of outfit.gear) node.setEnabled(shown.has(name));
}

/** The worn entries that show each weapon the figure carries, sheathed for the right hand or the tool slot. */
export function previewWeapons(outfit: ReturnType<typeof outfitNodes>) {
	const kinds = new Set(
		[...outfit.gear.keys()]
			.filter((name) => /^[a-z]+@/.test(name))
			.map((name) => name.split("@")[0]),
	);
	return [...kinds].map(
		(kind) => `${kind}:${kind === "knife" ? "tool" : "rightHand"}`,
	);
}

/**
 * Draws the blade carried in a hand slot into that hand, or sheathes it again. The game does not call
 * it yet: combat will, while the sheath stays on the hip.
 */
export function drawWeapon(
	outfit: ReturnType<typeof outfitNodes>,
	slot: "rightHand" | "leftHand",
	draw = true,
) {
	if (draw) outfit.carried.drawn.add(slot);
	else outfit.carried.drawn.delete(slot);
	showGear(outfit);
}

/**
 * Shows the worn outfit and hides the skin panels enclosed by its shells.
 * A swappable head replaces the body’s own head, shaped by the face settings.
 */
export type WearStyle = [
	head?: string,
	hair?: string,
	beard?: string,
	face?: FaceShape,
];
export function wear(
	outfit: ReturnType<typeof outfitNodes>,
	worn: ReadonlySet<string>,
	...[head, hair, beard, face]: WearStyle
) {
	for (const [name, node] of outfit.garments) {
		// `shirt@tunic` is the part of the shirt the tunic covers; `pack+cloak` the pack worn over the cloak.
		const [shell = name, cover] = name.split("@");
		const [garment = shell, over] = shell.split("+");
		node.setEnabled(
			worn.has(garment) &&
				!(cover && worn.has(cover)) &&
				!(over && !worn.has(over)),
		);
	}
	for (const [name, node] of outfit.heads) node.setEnabled(name === head);
	// Every helmet variant (`helmet`, `helmet-hammered`) hides the hair, which would pierce its dome.
	const helmeted = [...worn].some((name) => /^helmet(-|$)/.test(name));
	for (const [name, node] of outfit.hairs)
		node.setEnabled(name === hair && !worn.has("hood") && !helmeted);
	for (const [name, node] of outfit.beards) node.setEnabled(name === beard);
	shapeFace(outfit, head, face);
	// Hair and beards are built on face-a; each carries a shape key per other face that fits it to that skull.
	for (const node of [...outfit.hairs.values(), ...outfit.beards.values()])
		for (const mesh of [node, ...node.getChildMeshes(false)]) {
			const targets = (mesh as Partial<AbstractMesh>).morphTargetManager;
			for (let i = 0; i < (targets?.numTargets ?? 0); i++) {
				const target = targets?.getTarget(i);
				if (target) target.influence = target.name === head ? 1 : 0;
			}
		}
	for (const item of outfit.items) item.setEnabled(false);
	outfit.carried.worn = new Set(
		[...worn].filter((entry) => entry.includes(":")),
	);
	showGear(outfit);
	// A generated boot (`boots-laced`) covers the bare foot; the tall riding boot covers the calf as the original does.
	// Their shafts clear the leg skin they leave (tools/animation/figure_boots.py).
	const booted = [...worn].some((name) => name.startsWith("boots-"));
	const tall = worn.has("boots-riding");
	for (const { node, under } of outfit.skins) {
		// Either cuff alone can leave skin showing; together they overlap at the shins.
		const cuffsOverlap =
			node.name === "skin-shins" && worn.has("boots") && worn.has("trousers");
		node.setEnabled(
			!cuffsOverlap &&
				!(booted && node.name === "skin-boots") &&
				!(tall && node.name === "skin-boots+calf") &&
				!under.some((name) =>
					name === "head"
						? Boolean(head && outfit.heads.has(head))
						: worn.has(name),
				),
		);
	}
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

/** Whether the worn garments include boots, the figure's own or a generated variant, which all stand on the same sole. */
export function wearsBoots(worn: ReadonlySet<string>) {
	return [...worn].some((name) => /^boots(-|$)/.test(name));
}

/** Skin tones, as multipliers of the generated textures (index 1 keeps them as made). */
const skinTones = [
	[1.12, 1.08, 1.02],
	[1, 1, 1],
	[0.9, 0.82, 0.74],
	[0.78, 0.66, 0.55],
	[0.6, 0.48, 0.38],
	[0.42, 0.32, 0.26],
] as const;

/**
 * Tints a figure's skin (body pieces and faces), its hair and beard (a `#rrggbb` colour, the baked brown
 * without one) and its irises (painted brown without one). The figure must own its materials (spawned
 * with cloned materials), or every person sharing them changes too.
 */
export function tintFigure(
	root: TransformNode,
	skin: number,
	hair?: string,
	eyes?: string,
) {
	const skinTone = skinTones[skin] ?? skinTones[1];
	const hairTone = hairMultiplier(hair);
	const eyeMeshes: Mesh[] = [];
	for (const mesh of root.getChildMeshes(false)) {
		let node: { name: string; parent: unknown } | null = mesh;
		let tone: readonly number[] | undefined;
		while (node && !tone) {
			if (node.name === "skin" || /^(skin|head)-/.test(node.name))
				tone = skinTone;
			else if (/^(hair|beard)-/.test(node.name)) tone = hairTone;
			else if (node.name === "eyes" && mesh instanceof Mesh)
				eyeMeshes.push(mesh);
			node = node.parent as typeof node;
		}
		const material = mesh.material as {
			albedoColor?: { set(r: number, g: number, b: number): void };
		} | null;
		if (tone && material?.albedoColor)
			material.albedoColor.set(tone[0] ?? 1, tone[1] ?? 1, tone[2] ?? 1);
	}
	tintEyes(eyeMeshes, eyes);
}
