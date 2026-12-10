import type { AssetContainer } from "@babylonjs/core/assetContainer.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { combatPoses, replays } from "./combat-poses";
import {
	figureClips as clipPlayer,
	gaitStride,
	locomotion,
} from "./figure-clips";
import {
	bakeHairFit,
	drawWeapon,
	figureBody,
	outfitNodes,
	tintFigure,
	wear,
	wearsBoots,
} from "./figure-equipment";
import { figureGrounding } from "./figure-grounding";
import { figureProportions } from "./figure-proportions";
import { type FigureLook, figureLook } from "./figure-variety";

/** The wolf pack's models are drawn at this scale, to sit beside the 1.8 m figures. */
export const wolfScale = 0.44;
/** The doe stands about 4.3 units tall in its source: drawn 1.5 m to the top of its head. */
const deerScale = 0.35;
/** How tall the game draws every figure, in metres. */
export const figureHeight = 1.8;
export type FordPawn = "company" | "villager" | "raider" | "wolf" | "deer";

const colors = { company: "#75d7ae", villager: "#f0d998", raider: "#e79a5a" };

export function fordMaterial(
	scene: Scene,
	name: string,
	tint: string,
	lit = true,
) {
	const surface = new StandardMaterial(name, scene);
	surface.diffuseColor = Color3.FromHexString(tint);
	surface.specularColor.set(0, 0, 0);
	if (!lit) {
		surface.disableLighting = true;
		surface.emissiveColor.copyFrom(surface.diffuseColor);
	}
	return surface;
}

function cloth(scene: Scene, kind: keyof typeof colors) {
	const width = 32;
	const data = new Uint8Array(width * width * 4);
	for (let y = 0; y < width; y++) {
		for (let x = 0; x < width; x++) {
			const ink =
				kind === "company"
					? (y >= 12 && y <= 14) || (y >= 20 && y <= 22)
					: kind === "villager"
						? y >= 14 && y <= 19
						: y >= 10 && y <= 23 && (x + y) % 12 < 4;
			const value = ink ? 45 : 255;
			data.set([value, value, value, 255], (y * width + x) * 4);
		}
	}
	const material = fordMaterial(scene, kind, colors[kind]);
	const texture = RawTexture.CreateRGBATexture(
		data,
		width,
		width,
		scene,
		true,
		false,
		Texture.TRILINEAR_SAMPLINGMODE,
	);
	texture.wrapV = Texture.CLAMP_ADDRESSMODE;
	material.diffuseTexture = texture;
	material.emissiveColor = Color3.FromHexString(colors[kind]).scale(0.13);
	return material;
}

function factionCloth(scene: Scene) {
	return {
		company: cloth(scene, "company"),
		villager: cloth(scene, "villager"),
		raider: cloth(scene, "raider"),
	};
}

function tintPawn(root: TransformNode, material: StandardMaterial) {
	for (const mesh of root.getChildMeshes()) {
		if (mesh.material?.name === "Faction cloth") mesh.material = material;
	}
}

const humanoidClips = {
	idle: "Idle",
	work: "Idle",
	rest: "Idle",
	walk: "Walk",
	run: "Run",
	sneak: "Walk",
	swim: "Walk",
	tread: "Idle",
	sit: "Idle",
	windUp: "Sword_Slash",
	strike: "Sword_Slash",
	stab: "Sword_Slash",
	punch: "Sword_Slash",
	parry: "Idle",
	dodge: "HitRecieve",
	stagger: "HitRecieve",
	down: "Death",
	rise: "Idle",
	kneel: "KneelWork",
	open: "OpenChest",
};
const wolfClips = {
	idle: "Idle",
	work: "Idle",
	rest: "Idle",
	walk: "Walk",
	run: "Gallop",
	sneak: "Walk",
	swim: "Walk",
	tread: "Idle",
	sit: "Idle",
	windUp: "Idle_2_HeadLow",
	strike: "Attack",
	stab: "Attack",
	punch: "Attack",
	parry: "Idle_HitReact1",
	dodge: "Idle_HitReact1",
	stagger: "Idle_HitReact1",
	down: "Death",
	rise: "Idle",
	kneel: "Idle",
	open: "Idle",
};
// A deer grazes as it works, lifts its head on the alert (idle) and only ever flinches from a blow.
const deerClips = {
	...wolfClips,
	work: "Eating",
	rest: "Idle_Headlow",
	windUp: "Idle",
	strike: "Idle",
	stab: "Idle",
	punch: "Idle",
	parry: "Idle_HitReact_Left",
	dodge: "Idle_HitReact_Left",
	stagger: "Idle_HitReact_Left",
};
// Generated figures carry motion-captured clips under these names; the person's look picks a work and a rest clip.
const figureClips = (
	figure: AssetContainer,
	work: string,
	rest: string,
	idle = "Idle",
) => {
	const has = (name: string) =>
		figure.animationGroups.some((group) => group.name === name);
	const or = (name: string, fallback: string) => (has(name) ? name : fallback);
	const strike = or("Strike", "Idle");
	return {
		idle,
		work,
		rest,
		walk: "Walk",
		run: or("Run", "Walk"),
		sneak: or("Sneak", "Walk"),
		swim: or("Swim", "Walk"),
		tread: or("Tread", "Idle"),
		sit: or("Sit", "Idle"),
		windUp: strike,
		strike,
		stab: or("Stab", strike),
		punch: or("Punch", strike),
		parry: or("Block", "Idle"),
		dodge: or("Duck", or("Crouch", "Idle")),
		stagger: or("Stagger", "Idle"),
		down: or("Death", "Idle"),
		rise: or("GetUp", "Idle"),
		kneel: or("KneelWork", "Idle"),
		open: or("OpenChest", "Idle"),
	};
};
export type Pose = keyof typeof humanoidClips;
// In deep water the body floats: no feet to plant on the river bed.
const swimming = (pose: Pose) => pose === "swim" || pose === "tread";

/** A look made in the character creator: which base body (0 woman, 1 man) and the choices on it. */
export type ChosenLook = {
	figure: number;
	look: Omit<FigureLook, "work" | "rest" | "idle"> & { idle?: string };
};

export function fordPawnModels(
	scene: Scene,
	people: AssetContainer,
	wolves: AssetContainer,
	figures: AssetContainer[] = [],
	deer?: AssetContainer,
) {
	const fabrics = factionCloth(scene);
	let unnamed = 1_000_000;
	return (
		kind: FordPawn,
		parent: TransformNode,
		seed = unnamed++,
		chosen?: ChosenLook,
	) => {
		const wolf = kind === "wolf" || kind === "deer";
		// People are drawn from the generated base bodies: a seed fixes body, face, hair and garments,
		// unless the player made this person in the creator.
		const figure =
			!wolf && figures.length
				? figures[(chosen?.figure ?? seed) % figures.length]
				: undefined;
		const parts = figure && {
			heads: names(figure, "head-"),
			hairs: names(figure, "hair-"),
			beards: names(figure, "beard-"),
			clips: figure.animationGroups.map(({ name }) => name),
		};
		const drawn =
			figure && parts && !wolf
				? figureLook(seed, kind, parts, parts.beards.length > 0)
				: undefined;
		const look = drawn && chosen ? { ...drawn, ...chosen.look } : drawn;
		const asset =
			figure ?? (kind === "deer" && deer ? deer : wolf ? wolves : people);
		const clips = figure
			? figureClips(
					figure,
					look?.work ?? "Idle",
					look?.rest ?? "Idle",
					look?.idle,
				)
			: kind === "deer"
				? deerClips
				: wolf
					? wolfClips
					: humanoidClips;
		const model = new TransformNode(kind, scene);
		model.parent = parent;
		// The sources face +Z. Normalize the wolf pack's larger scale to the slice.
		if (wolf) model.scaling.setAll(kind === "deer" ? deerScale : wolfScale);
		// Keep the source names: outfits and proportions find their pieces and joints by name.
		// Figures own their materials so each person can carry their own skin and hair tones.
		const spawned = asset.instantiateModelsToScene(
			(name) => name,
			Boolean(figure),
			{
				doNotInstantiate: true,
			},
		);
		let figureScale = 1;
		let bootRise = 0;
		let boots = look ? wearsBoots(look.worn) : true;
		let outfit: ReturnType<typeof outfitNodes> | undefined;
		if (figure) {
			// Generated figures are exported facing +Z like the other sources, at an arbitrary scale: fit them to `figureHeight`.
			const inner = new TransformNode("figure", scene);
			inner.parent = model;
			for (const root of spawned.rootNodes) root.parent = inner;
			// The bounds come back in world space: residents are placed before they are built, so measure from the model.
			const base = model.computeWorldMatrix(true).getTranslation();
			const bounds = inner.getHierarchyBoundingVectors(true, figureBody);
			const min = bounds.min.subtract(base);
			const max = bounds.max.subtract(base);
			const scale = figureHeight / (max.y - min.y);
			const sole = (name: string) =>
				inner.getHierarchyBoundingVectors(
					true,
					(mesh) =>
						mesh.name === name || mesh.name.startsWith(`${name}_primitive`),
				).min.y;
			const rise = (sole("garment-boots") - sole("skin-boots")) * scale;
			if (Number.isFinite(rise) && Math.abs(rise) < 0.02) bootRise = rise;
			inner.scaling.setAll(scale);
			figureScale = scale;
			inner.position.set(
				-((min.x + max.x) / 2) * scale,
				-min.y * scale,
				-((min.z + max.z) / 2) * scale,
			);
			if (look) {
				outfit = outfitNodes(model);
				wear(outfit, look.worn, look.head, look.hair, look.beard, look.face);
				bakeHairFit(outfit);
				tintFigure(model, look.skin, look.hairColour, look.eyeColour);
				const shape = figureProportions(model, spawned.animationGroups);
				if (shape) {
					const ankleHeight = shape.ankleHeight();
					shape.apply(look.proportions);
					model.position.y += ankleHeight - shape.ankleHeight();
				}
			}
		} else {
			for (const root of spawned.rootNodes) root.parent = model;
			if (!wolf) tintPawn(model, fabrics[kind]);
		}
		for (const mesh of model.getChildMeshes()) {
			mesh.isPickable = false;
			if (mesh instanceof Mesh && mesh.skeleton) {
				// For skinning, expand the bind-pose bounds once to include attack and fall.
				const box = mesh.getBoundingInfo().boundingBox;
				const pad = new Vector3(0.8, 0.4, 0.8);
				mesh.buildBoundingInfo(box.minimum.subtract(pad), box.maximum.add(pad));
			}
		}

		const groups = new Map(
			spawned.animationGroups.map((group) => [
				group.name.replace(/^Clone of /, ""),
				group,
			]),
		);
		const player = clipPlayer();
		const scale = figureScale * (look?.proportions.height ?? 1);
		const strideScale = scale * (look?.proportions.legs ?? 1);
		const grounding = figure && figureGrounding(model, bootRise);
		let phase = 0;
		let groundingClip: string | undefined;
		let current: Pose | undefined;
		let seconds = 0;
		let sampledReduced = false;
		parent.onDisposeObservable.addOnce(() => {
			for (const group of spawned.animationGroups) group.dispose();
			for (const skeleton of spawned.skeletons) skeleton.dispose();
		});
		return {
			pose(
				pose: Pose,
				elapsed: number,
				reduced: boolean,
				distance = 0,
				/** A swing held for a whole fight, a hostile's, plays again and again instead of freezing on its last frame. */
				repeat = false,
			) {
				if (grounding) grounding.restore();
				const group = groups.get(clips[pose]);
				if (!group) return false;
				const changed = current !== pose;
				const gait = figure && locomotion(clips[pose]);
				groundingClip = gait ? clips[pose] : undefined;
				if (changed) {
					const last = current && clips[current];
					// Blows, blocks and falls crossfade so one never snaps into the next.
					const blend = Boolean(
						(!reduced &&
							(combatPoses.has(pose) ||
								pose === "down" ||
								(current && combatPoses.has(current)))) ||
							(figure &&
								!reduced &&
								(swimming(pose) ||
									(current && swimming(current)) ||
									last === clips.sneak ||
									pose === "sneak" ||
									(gait &&
										(last === clips.idle ||
											last === clips.work ||
											locomotion(last))) ||
									(locomotion(last) &&
										(pose === "idle" || pose === "work" || pose === "rest")))),
					);
					if (!gait || !locomotion(last)) phase = 0;
					current = pose;
					seconds = 0;
					player.select(group, blend);
				}
				const loop =
					pose === "idle" ||
					pose === "work" ||
					pose === "rest" ||
					pose === "walk" ||
					pose === "run" ||
					pose === "sneak" ||
					pose === "swim" ||
					pose === "tread" ||
					pose === "sit" ||
					// A biting wolf snaps again and again; held on its last frame, its head stayed thrust out.
					replays(pose, repeat, wolf);
				const span = group.to - group.from;
				const fps = group.targetedAnimations[0]?.animation.framePerSecond ?? 60;
				// The sword clip opens on a wind-up: a swing played from it starts past that.
				const start =
					clips[pose] === clips.strike && pose !== "windUp" && !wolf ? 0.27 : 0;
				const end = pose === "windUp" && !wolf ? 0.27 : 1;
				if (reduced) {
					if (!changed && sampledReduced) return false;
					sampledReduced = true;
					const at = {
						down: 1,
						windUp: wolf ? 0.45 : end,
						strike: 0.52,
						stab: 0.52,
						punch: 0.52,
						parry: 0.5,
						dodge: 0.5,
						stagger: 0.38,
						rise: 1,
						kneel: 0.5,
						open: 0.5,
					} as const;
					player.sample(
						group.from + span * (pose in at ? at[pose as keyof typeof at] : 0),
						0,
						true,
					);
					return true;
				}
				const resume = sampledReduced;
				sampledReduced = false;
				const previous = seconds;
				seconds = Math.min(
					loop ? Infinity : (span * (end - start)) / fps,
					seconds + elapsed / 1000,
				);
				if (!changed && !resume && previous === seconds && !player.blending)
					return false;
				if (gait)
					phase =
						(phase + distance / (gaitStride(clips[pose]) * strideScale)) % 1;
				const offset = gait
					? phase * span
					: loop
						? (seconds * fps) % span
						: span * start + seconds * fps;
				player.sample(group.from + offset, elapsed);
				return true;
			},
			/** Draws the blade carried in a hand into it, or sheathes it again. */
			draw(slot: "rightHand" | "leftHand", on: boolean) {
				if (outfit) drawWeapon(outfit, slot, on);
			},
			/** Dress the figure in the garments its equipped items show. */
			dress(worn: ReadonlySet<string>) {
				if (boots !== wearsBoots(worn)) {
					boots = wearsBoots(worn);
					if (grounding) grounding.release();
				}
				if (outfit && look)
					wear(outfit, worn, look.head, look.hair, look.beard, look.face);
			},
			ground(
				height: (x: number, z: number) => number,
				near: boolean,
				reduced: boolean,
			) {
				if (!grounding) return;
				if (
					!near ||
					current === "down" ||
					(current && swimming(current)) ||
					// Seated, the legs fold under the body: no feet to plant.
					current === "sit" ||
					current === "strike" ||
					current === "stagger"
				) {
					grounding.release();
					return;
				}
				// On the move the clip plays as it is: planting each stance foot made the legs jitter.
				if (groundingClip) {
					grounding.release();
					return grounding.measure(height, boots);
				}
				return grounding.solve(
					height,
					reduced ? undefined : groundingClip,
					phase,
					player.blending,
					boots,
				);
			},
		};
	};
}

/** Names of a figure file's swappable pieces with a given prefix (head-, hair-, beard-). */
function names(figure: AssetContainer, prefix: string) {
	return [
		...new Set(
			figure.transformNodes
				.map(({ name }) => name)
				.concat(figure.meshes.map(({ name }) => name))
				.filter(
					(name) => name.startsWith(prefix) && !name.includes("_primitive"),
				)
				.map((name) => name.slice(prefix.length)),
		),
	];
}
