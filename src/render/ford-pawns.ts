import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup.js";
import type { AssetContainer } from "@babylonjs/core/assetContainer.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";

export type FordPawn = "company" | "villager" | "raider" | "wolf";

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

export function factionCloth(scene: Scene) {
	return {
		company: cloth(scene, "company"),
		villager: cloth(scene, "villager"),
		raider: cloth(scene, "raider"),
	};
}

export function tintPawn(root: TransformNode, material: StandardMaterial) {
	for (const mesh of root.getChildMeshes()) {
		if (mesh.material?.name === "Faction cloth") mesh.material = material;
	}
}

const humanoidClips = {
	idle: "Idle",
	walk: "Walk",
	run: "Run",
	windUp: "Sword_Slash",
	strike: "Sword_Slash",
	stagger: "HitRecieve",
	down: "Death",
};
const wolfClips = {
	idle: "Idle",
	walk: "Walk",
	run: "Gallop",
	windUp: "Idle_2_HeadLow",
	strike: "Attack",
	stagger: "Idle_HitReact1",
	down: "Death",
};
// Generated figures carry motion-captured clips under these names; older figures lack some and fall back.
const figureClips = (figure: AssetContainer) => {
	const has = (name: string) =>
		figure.animationGroups.some((group) => group.name === name);
	const or = (name: string, fallback: string) => (has(name) ? name : fallback);
	const strike = or("Strike", "Idle");
	return {
		idle: "Idle",
		walk: "Walk",
		run: or("Run", "Walk"),
		windUp: strike,
		strike,
		stagger: or("Stagger", "Idle"),
		down: or("Death", "Idle"),
	};
};
type Pose = keyof typeof humanoidClips;

export function fordPawnModels(
	scene: Scene,
	people: AssetContainer,
	wolves: AssetContainer,
	statues: AssetContainer[] = [],
) {
	const fabrics = factionCloth(scene);
	let statueIndex = 0;
	return (kind: FordPawn, parent: TransformNode) => {
		// Experiment: generated characters stand in for the company pawns.
		const figure =
			kind === "company" && statues.length
				? statues[statueIndex++ % statues.length]
				: undefined;
		const wolf = kind === "wolf";
		const asset = figure ?? (wolf ? wolves : people);
		const clips = figure
			? figureClips(figure)
			: wolf
				? wolfClips
				: humanoidClips;
		const model = new TransformNode(kind, scene);
		model.parent = parent;
		// The sources face +Z. Normalize the wolf pack's larger scale to the slice.
		if (wolf) model.scaling.setAll(0.44);
		const spawned = asset.instantiateModelsToScene(undefined, false, {
			doNotInstantiate: true,
		});
		if (figure) {
			// Generated figures are exported facing +Z like the other sources, at an arbitrary scale: fit them to 1.8 m.
			const inner = new TransformNode("figure", scene);
			inner.parent = model;
			for (const root of spawned.rootNodes) root.parent = inner;
			const { min, max } = inner.getHierarchyBoundingVectors(true);
			const scale = 1.8 / (max.y - min.y);
			inner.scaling.setAll(scale);
			inner.position.set(
				-((min.x + max.x) / 2) * scale,
				-min.y * scale,
				-((min.z + max.z) / 2) * scale,
			);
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
		let playing: AnimationGroup | undefined;
		let current: Pose | undefined;
		let seconds = 0;
		let sampledReduced = false;
		parent.onDisposeObservable.addOnce(() => {
			for (const group of spawned.animationGroups) group.dispose();
			for (const skeleton of spawned.skeletons) skeleton.dispose();
		});
		return {
			pose(pose: Pose, elapsed: number, reduced: boolean) {
				const group = groups.get(clips[pose]);
				if (!group) return false;
				const changed = current !== pose;
				if (changed) {
					current = pose;
					seconds = 0;
					playing?.stop();
					playing = group;
					group.start(true);
					group.pause();
				}
				const loop = pose === "idle" || pose === "walk" || pose === "run";
				const span = group.to - group.from;
				const fps = group.targetedAnimations[0]?.animation.framePerSecond ?? 60;
				const start = pose === "strike" && !wolf ? 0.27 : 0;
				const end = pose === "windUp" && !wolf ? 0.27 : 1;
				if (reduced) {
					if (!changed && sampledReduced) return false;
					sampledReduced = true;
					const at = {
						down: 1,
						windUp: wolf ? 0.45 : end,
						strike: 0.52,
						stagger: 0.38,
					} as const;
					group.goToFrame(
						group.from + span * (pose in at ? at[pose as keyof typeof at] : 0),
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
				if (!changed && !resume && previous === seconds) return false;
				const offset = loop
					? (seconds * fps) % span
					: span * start + seconds * fps;
				group.goToFrame(group.from + offset);
				return true;
			},
		};
	};
}
