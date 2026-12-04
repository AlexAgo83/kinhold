import type { AssetContainer } from "@babylonjs/core/assetContainer.js";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import type { Material } from "@babylonjs/core/Materials/material.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import {
	type Fitting,
	fitProp,
	outfitNodes,
	propNodes,
	tintFigure,
	wear,
} from "./figure-equipment";
import { type Proportions, proportionFigure } from "./figure-proportions";
import { fordLight } from "./ford-light";
import { factionCloth, fordMaterial, tintPawn } from "./ford-pawns";
import { loadModel } from "./model-assets";
import type { ModelId } from "./model-manifest";

export function modelPreview(canvas: HTMLCanvasElement) {
	// Draw at the screen's real pixel density (capped at 2), or HiDPI screens get a blurred upscale.
	const engine = new Engine(canvas, true, { limitDeviceRatio: 2 }, true);
	const scene = new Scene(engine);
	scene.useRightHandedSystem = true;
	const camera = new ArcRotateCamera(
		"orbit",
		0.95,
		1.24,
		4,
		Vector3.Up(),
		scene,
	);
	camera.attachControl(canvas, true);
	camera.minZ = 0.03;
	camera.maxZ = 1500;
	camera.wheelDeltaPercentage = 0.08;
	const light = fordLight(scene);
	const ground = CreateGround(
		"model-ground",
		{ width: 300, height: 300 },
		scene,
	);
	ground.material = fordMaterial(scene, "model-ground", "#877e62");
	ground.position.y = -0.02;
	ground.isPickable = false;
	const fabrics = factionCloth(scene);
	let asset: AssetContainer | undefined;
	let root: TransformNode | undefined;
	let request = 0;
	let finishDraw: ((drawn: boolean) => void) | undefined;
	let modelDrawn = false;
	let original = new Map<AbstractMesh, Material>();
	let clip: string | undefined;
	let props = propNodes(undefined);
	let outfit = outfitNodes(undefined);
	let speed = 1;
	let dirty = true;
	let cameraView = "";
	const resize = new ResizeObserver(() => {
		const width = canvas.clientWidth;
		const height = canvas.clientHeight;
		const scale = Math.min(1, 960 / width, 640 / height);
		engine.setSize(Math.round(width * scale), Math.round(height * scale));
		dirty = true;
	});
	resize.observe(canvas);
	engine.runRenderLoop(() => {
		camera.update();
		const view = [
			camera.alpha,
			camera.beta,
			camera.radius,
			...camera.target.asArray(),
		].join();
		if (dirty || view !== cameraView || clip || finishDraw) {
			const effectsPending = !engine.areAllEffectsReady();
			scene.render();
			if (modelDrawn) finishDraw?.(true);
			dirty = effectsPending || !engine.areAllEffectsReady();
		}
		cameraView = view;
	});
	return {
		async show(id: ModelId) {
			const pending = ++request;
			finishDraw?.(false);
			delete canvas.dataset.ready;
			const next = await loadModel(scene, id);
			if (pending !== request) {
				next.dispose();
				return;
			}
			asset?.dispose();
			root?.dispose();
			clip = undefined;
			original = new Map();
			asset = next;
			asset.addAllToScene();
			root = new TransformNode(id, scene);
			for (const node of asset.rootNodes) node.parent = root;
			const meshes = root.getChildMeshes();
			for (const mesh of meshes) {
				mesh.isPickable = false;
				if (mesh.material?.name === "Faction cloth")
					original.set(mesh, mesh.material);
			}
			const { min, max } = root.getHierarchyBoundingVectors();
			const size = max.subtract(min);
			const radius = size.length() * 1.23;
			root.position.y = -min.y;
			camera.target.set(
				(min.x + max.x) / 2,
				size.y * 0.48,
				(min.z + max.z) / 2,
			);
			camera.radius = radius;
			camera.lowerRadiusLimit = radius * 0.28;
			camera.upperRadiusLimit = radius * 4;
			camera.alpha = 0.95;
			camera.beta = 1.24;
			props = propNodes(root, 1.8 / size.y);
			outfit = outfitNodes(root);
			const idle = asset.animationGroups.find(({ name }) => name === "Idle");
			idle?.start(true).pause();
			// Resolve after the model reaches a frame. The floor and sky can draw earlier.
			const drawn = new Promise<boolean>((resolve) => {
				const observers = meshes
					.filter((mesh): mesh is Mesh => mesh instanceof Mesh)
					.map((mesh) =>
						mesh.onAfterRenderObservable.add(() => {
							modelDrawn = true;
						}),
					);
				finishDraw = (drawn) => {
					for (const observer of observers) observer.remove();
					finishDraw = undefined;
					modelDrawn = false;
					if (drawn) canvas.dataset.ready = "true";
					resolve(drawn);
				};
			});
			return {
				drawn,
				triangles: asset.meshes.reduce(
					(total, mesh) =>
						total + (mesh.getTotalIndices() || mesh.getTotalVertices()) / 3,
					0,
				),
				animations: asset.animationGroups.map((group) => group.name),
				factionPatterns: original.size > 0,
				props: [...props.keys()],
				garments: [...outfit.garments.keys()],
				heads: [...outfit.heads.keys()],
				hairs: [...outfit.hairs.keys()],
				beards: [...outfit.beards.keys()],
				proportions: root
					.getDescendants(false)
					.some(({ name }) => name === "thigh.L"),
			};
		},
		play(name: string | undefined) {
			clip = name;
			// Tests and tools read which clip is playing.
			canvas.dataset.clip = name ?? "";
			for (const group of asset?.animationGroups ?? []) {
				group.stop();
				if (group.name === name) {
					group.start(true, speed || 1);
					if (!speed) group.pause();
				}
			}
			dirty = true;
		},
		speed(ratio: number) {
			speed = ratio;
			const group = asset?.animationGroups.find(({ name }) => name === clip);
			if (!group) return;
			if (ratio) {
				group.speedRatio = ratio;
				group.play(true);
			} else group.pause();
			dirty = true;
		},
		step() {
			const group = asset?.animationGroups.find(({ name }) => name === clip);
			const animatable = group?.animatables[0];
			if (!group || !animatable) return;
			group.pause();
			speed = 0;
			const next = animatable.masterFrame + 1;
			group.goToFrame(next > group.to ? group.from : next);
			dirty = true;
		},
		proportions(values: Proportions) {
			if (!root || !asset) return;
			const shift = proportionFigure(root, asset.animationGroups, values);
			if (shift !== undefined) root.position.y += shift;
			dirty = true;
		},
		wear(worn: string[], head?: string, hair?: string, beard?: string) {
			wear(outfit, new Set(worn), head, hair, beard);
			dirty = true;
		},
		fit(name: string, fitting: Fitting) {
			const prop = props.get(name);
			if (prop) fitProp(prop, fitting);
			dirty = true;
		},
		tint(kind: keyof typeof fabrics | undefined) {
			for (const [mesh, material] of original) mesh.material = material;
			if (kind && root) tintPawn(root, fabrics[kind]);
			dirty = true;
		},
		colour(skin: number, hair: number) {
			if (root) tintFigure(root, skin, hair);
			dirty = true;
		},
		hour(hour: number) {
			light(hour);
			dirty = true;
		},
	};
}
