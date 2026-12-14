import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { type FaceShape, shapeFace } from "./face-shape";
import {
	bodyHairColour,
	hairMultiplier,
	skinMultiplier,
	tintEyes,
} from "./figure-colours";
import { headFrame, layerSkin } from "./skin-layers";
import type { SkinLayers } from "./skin-paint";

/**
 * A kind without a model of its own is drawn as the kind it derives from; the table is the one of
 * src/sim/item-looks.ts, which src/app/item-looks.test.ts holds this copy to (render may not import it).
 */
export const modelLooks: Readonly<Record<string, string>> = {
	shortCloak: "cloak",
	furMantle: "cloak",
	longTunic: "shirt",
	paddedUndershirt: "shirt",
	jerkin: "gambeson",
	brigandine: "gambeson",
	woolTrousers: "braies",
	leatherChausses: "braies",
	mittens: "gloves",
	gauntlets: "gloves",
	satchel: "pack",
	frameRucksack: "pack",
	sandals: "boots",
	mailHauberk: "gambeson",
	paddedTrousers: "braies",
	mailChausses: "braies",
	heavyBoots: "boots",
};
const lookOf = (kind: string) => modelLooks[kind] ?? kind;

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

/** A garment is covered by its own name or by a generated variant of it (`tunic` by a `tunic-<variant>`). */
function covers(worn: ReadonlySet<string>, cover: string) {
	return (
		worn.has(cover) || [...worn].some((name) => name.startsWith(`${cover}-`))
	);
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
	wornKinds: ReadonlySet<string>,
	...[head, hair, beard, face]: WearStyle
) {
	// A derived kind (a short cape, a jerkin) is drawn as the kind it derives from, any `:slot` suffix kept.
	const worn = new Set(
		[...wornKinds].map((name) => {
			const [kind = name, ...rest] = name.split(":");
			return [lookOf(kind), ...rest].join(":");
		}),
	);
	for (const [name, node] of outfit.garments) {
		// `shirt@tunic` is the part of the shirt the tunic covers; `pack+cloak` the pack worn over the cloak.
		const [shell = name, cover] = name.split("@");
		const [garment = shell, over] = shell.split("+");
		node.setEnabled(
			worn.has(garment) &&
				!(cover && covers(worn, cover)) &&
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
	// A generated boot (`boots-riding`) covers the bare foot, and its shaft the calf as the original
	// does; above it the shaft clears the leg skin (tools/animation/figure_boots.py).
	const booted = [...worn].some((name) => name.startsWith("boots-"));
	// A generated trousers variant (`trousers-<variant>`) covers the legs as the original does.
	const trousered = [...worn].some((name) => /^trousers(-|$)/.test(name));
	// A generated tunic variant (`tunic-<variant>`) hides the torso skin as the tunic does; the sleeves token
	// stands for the tunic's own long sleeves, which a short-sleeved variant does not have.
	const tunicked = [...worn].some((name) => /^tunic(-|$)/.test(name));
	for (const { node, under } of outfit.skins) {
		// Either cuff alone can leave skin showing; together they overlap at the shins.
		const cuffsOverlap =
			node.name === "skin-shins" && worn.has("boots") && trousered;
		node.setEnabled(
			!cuffsOverlap &&
				!(booted && node.name === "skin-boots") &&
				!(booted && node.name === "skin-boots+calf") &&
				!under.some((name) =>
					name === "head"
						? Boolean(head && outfit.heads.has(head))
						: name === "trousers"
							? trousered
							: name === "tunic"
								? tunicked
								: name === "sleeves"
									? worn.has("tunic")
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

/** How a figure is coloured: `#rrggbb` skin, hair and iris colours (as made without one) and skin layers. */
export type FigureTint = {
	skinColour?: string;
	hairColour?: string;
	eyeColour?: string;
	skinLayers?: SkinLayers;
};

/**
 * Tints a figure's skin (body pieces and faces), its hair and beard (the baked brown without a colour)
 * and its irises (painted brown without one), and paints its skin layers. The figure must own its
 * materials (spawned with cloned materials), or every person sharing them changes too.
 */
export function tintFigure(root: TransformNode, tint: FigureTint) {
	const skinTone = skinMultiplier(tint.skinColour);
	const hairTone = hairMultiplier(tint.hairColour);
	const eyeMeshes: Mesh[] = [];
	const skinMeshes: Mesh[] = [];
	let head: Mesh | undefined;
	for (const mesh of root.getChildMeshes(false)) {
		let node: { name: string; parent: unknown } | null = mesh;
		let tone: readonly number[] | undefined;
		while (node && !tone) {
			if (node.name === "skin" || /^(skin|head)-/.test(node.name)) {
				tone = skinTone;
				// The head's eyebrows and lashes share its node but not its skin texture.
				if (mesh instanceof Mesh && !/hair/i.test(mesh.material?.name ?? "")) {
					skinMeshes.push(mesh);
					if (!head && /^(skin-head|head-)/.test(node.name)) head = mesh;
				}
			} else if (/^(hair|beard)-/.test(node.name)) tone = hairTone;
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
	tintEyes(eyeMeshes, tint.eyeColour);
	layerSkin(
		skinMeshes,
		head && headFrame(head),
		tint.skinLayers ?? {},
		bodyHairColour(tint.hairColour),
		skinTone.map((value) => value ** (1 / 2.2)),
	);
}
