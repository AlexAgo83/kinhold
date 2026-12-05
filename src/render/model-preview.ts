import type { AssetContainer } from "@babylonjs/core/assetContainer.js";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { MorphTarget } from "@babylonjs/core/Morph/morphTarget.js";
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
import { fordMaterial } from "./ford-pawns";
import { loadModel } from "./model-assets";
import type { ModelId } from "./model-manifest";
import { addStudioHat } from "./studio-hat";

export function modelPreview(
	canvas: HTMLCanvasElement,
	reportFrame?: (
		frame: { frame: number; length: number; elapsed: number } | undefined,
	) => void,
) {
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
	if (reportFrame) light(12);
	const ground = CreateGround(
		"model-ground",
		{ width: 300, height: 300 },
		scene,
	);
	ground.material = fordMaterial(scene, "model-ground", "#877e62");
	ground.position.y = -0.02;
	ground.isPickable = false;
	let asset: AssetContainer | undefined;
	let root: TransformNode | undefined;
	let request = 0;
	let finishDraw: ((drawn: boolean) => void) | undefined;
	let modelDrawn = false;
	let clip: string | undefined;
	let still = false;
	let props = propNodes(undefined);
	let outfit = outfitNodes(undefined);
	let speed = 1;
	let studioHour = 12;
	let groundOffset = 0;
	let studioProp: ReturnType<typeof props.get>;
	const activeGroup = () =>
		asset?.animationGroups.find(({ name }) => name === clip);
	let dirty = true;
	let cameraView = "";
	let framing: "face" | "body" | undefined;
	let center: Vector3 | undefined;
	let figureHeight = 1;
	let creatorFrame:
		| {
				model?: ModelId;
				framing?: "face" | "body";
				hour?: string;
				skin?: string;
				hairTone?: string;
		  }
		| undefined;
	let shoulderTarget: MorphTarget | null | undefined;
	let head: TransformNode | undefined;

	function frameFigure() {
		if (!center || !framing) return;
		const frameHeight = figureHeight * (root?.scaling.y ?? 1);
		camera.inertialRadiusOffset = 0;
		camera.inertialPanningX = 0;
		camera.inertialPanningY = 0;
		camera.beta = framing === "face" ? 1.5 : 1.39;
		if (framing === "face" && head) {
			head.computeWorldMatrix(true);
			camera.target.copyFrom(head.getAbsolutePosition());
			camera.target.y += frameHeight * 0.045;
			camera.radius = frameHeight * 0.45;
		} else {
			const landscape = canvas.clientWidth > canvas.clientHeight;
			camera.target.set(
				center.x,
				frameHeight * (landscape ? 0.45 : 0.5),
				center.z,
			);
			camera.radius = frameHeight * (landscape ? 1.75 : 1.57);
		}
		camera.lowerRadiusLimit = frameHeight * 0.22;
		dirty = true;
	}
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
		if (
			dirty ||
			view !== cameraView ||
			(clip && speed && !still) ||
			finishDraw
		) {
			const effectsPending = !engine.areAllEffectsReady();
			scene.render();
			// Publish the creator preview state once the frame is drawn.
			if (creatorFrame) {
				const visibleStyle = (styles: typeof outfit.heads) =>
					[...styles].find(([, node]) => node.isEnabled(false))?.[0] ?? "";
				Object.assign(canvas.dataset, creatorFrame, {
					alpha: String(camera.alpha),
					targetY: String(camera.target.y),
					radius: String(camera.radius),
					shoulderWide: String(shoulderTarget?.influence ?? 0),
					headStyle: visibleStyle(outfit.heads),
					hairStyle: visibleStyle(outfit.hairs),
					beardStyle: visibleStyle(outfit.beards),
				});
				creatorFrame = undefined;
			}
			if (reportFrame) {
				const group = activeGroup();
				const rate = group?.targetedAnimations[0]?.animation.framePerSecond;
				const frame = group?.animatables[0]?.masterFrame;
				reportFrame(
					group && rate && frame !== undefined
						? {
								frame,
								length: (group.to - group.from) / rate,
								elapsed: Math.max(0, (frame - group.from) / rate),
							}
						: undefined,
				);
				canvas.dataset.hour = String(studioHour);
				if (studioProp) {
					studioProp.node.computeWorldMatrix(true);
					canvas.dataset.propHeight = String(
						studioProp.node.getAbsolutePosition().y,
					);
				}
			}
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
			studioProp = undefined;
			delete canvas.dataset.propHeight;
			asset = next;
			asset.addAllToScene();
			root = new TransformNode(id, scene);
			for (const node of asset.rootNodes) node.parent = root;
			const meshes = root.getChildMeshes();
			for (const mesh of meshes) mesh.isPickable = false;
			const { min, max } = root.getHierarchyBoundingVectors();
			const size = max.subtract(min);
			const radius = size.length() * 1.23;
			groundOffset = -min.y;
			root.position.y = groundOffset;
			camera.target.set(
				(min.x + max.x) / 2,
				size.y * 0.48,
				(min.z + max.z) / 2,
			);
			camera.radius = radius;
			camera.lowerRadiusLimit = radius * 0.28;
			camera.upperRadiusLimit = radius * 4;
			camera.alpha = 0.95;
			camera.beta = reportFrame ? 1.37 : 1.24;
			if (reportFrame) camera.target.y = size.y * 0.53;
			center = camera.target.clone();
			figureHeight = size.y;
			if (framing) {
				head = root
					.getChildTransformNodes()
					.find(({ name }) => name === "head");
				shoulderTarget = meshes
					.map((mesh) =>
						mesh.morphTargetManager?.getTargetByName("shoulders-wide"),
					)
					.find((target) => target);
				creatorFrame = { ...creatorFrame, model: id, framing };
				frameFigure();
			}
			if (reportFrame) addStudioHat(root, size.y);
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
			const triangles = asset.meshes.reduce(
				(total, mesh) =>
					total + (mesh.getTotalIndices() || mesh.getTotalVertices()) / 3,
				0,
			);
			if (reportFrame) canvas.dataset.triangles = String(triangles);
			return {
				drawn,
				triangles,
				materials: asset.materials.length,
				textures: asset.textures.length,
				bones: new Set(
					asset.skeletons.flatMap(({ bones }) =>
						bones.map((bone) => bone.getTransformNode() ?? bone),
					),
				).size,
				animations: asset.animationGroups.map((group) => group.name),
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
		play(name: string | undefined, holdPose = false) {
			clip = name;
			still = holdPose;
			if (framing) camera.inertia = still ? 0 : 0.9;
			// Tests and tools read which clip is playing.
			canvas.dataset.clip = name ?? "";
			for (const group of asset?.animationGroups ?? []) {
				group.stop();
				if (group.name === name) {
					group.start(true, speed || 1);
					if (!speed || still) group.pause();
					if (still) group.goToFrame((group.from + group.to) / 2);
					else if (reportFrame && !speed) group.goToFrame(group.from);
				}
			}
			dirty = true;
		},
		speed(ratio: number) {
			speed = ratio;
			const group = activeGroup();
			if (!group) return;
			if (ratio) {
				group.speedRatio = ratio;
				group.play(true);
			} else group.pause();
			dirty = true;
		},
		step() {
			const group = activeGroup();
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
			if (framing) {
				if (creatorFrame?.model) frameFigure();
				creatorFrame ??= {};
			}
			dirty = true;
		},
		wear(worn: string[], head?: string, hair?: string, beard?: string) {
			wear(outfit, new Set(worn), head, hair, beard);
			if (framing) creatorFrame ??= {};
			dirty = true;
		},
		fit(name: string, fitting: Fitting) {
			const prop = props.get(name);
			if (prop) fitProp(prop, fitting);
			studioProp = prop;
			dirty = true;
		},
		scale(ratio: number) {
			if (!root) return;
			root.scaling.setAll(ratio);
			root.position.y = groundOffset * ratio;
			dirty = true;
		},
		colour(skin: number, hair: number) {
			if (root) tintFigure(root, skin, hair);
			if (framing)
				creatorFrame = {
					...creatorFrame,
					skin: String(skin),
					hairTone: String(hair),
				};
			dirty = true;
		},
		frame(mode: "face" | "body") {
			framing = mode;
			creatorFrame = { ...creatorFrame, framing };
			frameFigure();
		},
		rotate(radians: number) {
			camera.inertialAlphaOffset = 0;
			camera.alpha += radians;
			if (framing) creatorFrame ??= {};
			dirty = true;
		},
		hour(hour: number) {
			studioHour = hour;
			light(hour);
			if (framing) creatorFrame = { ...creatorFrame, hour: String(hour) };
			dirty = true;
		},
	};
}
