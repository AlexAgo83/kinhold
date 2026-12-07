import type { AnimationGroup } from "@babylonjs/core/Animations/animationGroup.js";
import type { AssetContainer } from "@babylonjs/core/assetContainer.js";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import { figureClips, gaitStride, locomotion } from "./figure-clips";
import {
	type Fitting,
	figureBody,
	fitProp,
	outfitNodes,
	previewWeapons,
	propNodes,
	tintFigure,
	wear,
} from "./figure-equipment";
import { figureFeetLevel } from "./figure-grounding";
import {
	fitPreviewBody,
	measurePreviewFigure,
	type PreviewBounds,
	projectPreviewBounds,
} from "./figure-preview-bounds";
import { figureProportions, type Proportions } from "./figure-proportions";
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
	capture = false, // a still image: readable frame, drawn at the canvas size (it is not in the page)
) {
	const options = { limitDeviceRatio: 2, preserveDrawingBuffer: capture };
	const engine = new Engine(canvas, true, options, true);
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
	let shape: ReturnType<typeof figureProportions>;
	let levelFeet: ReturnType<typeof figureFeetLevel> | undefined;
	let request = 0;
	let finishDraw: ((drawn: boolean) => void) | undefined;
	let modelDrawn = false;
	let clip: string | undefined;
	let still = false;
	let props = propNodes(undefined);
	let outfit = outfitNodes(undefined);
	let speed = 1;
	const player = figureClips();
	let group: AnimationGroup | undefined;
	let cursor = 0;
	let previousFrame = performance.now();
	let studioHour = 12;
	let groundOffset = 0;
	let studioScale = 1;
	let updatePlacement = false;
	let refit = false;
	let previewRevision = 0;
	let studioProp: ReturnType<typeof props.get>;
	let dirty = true;
	// The figure's nodes by name, for anchors(); rebuilt when another figure loads.
	let anchorRoot: typeof root;
	let anchorNodes = new Map<string, TransformNode>();
	let cameraView = "";
	let framing: "face" | "body" | undefined;
	let figureHeight = 1;
	let strideScale = 1;
	let creatorFrame:
		| {
				model?: ModelId;
				framing?: "face" | "body";
				hour?: string;
				skin?: string;
				hairTone?: string;
		  }
		| undefined;
	let head: TransformNode | undefined;

	function frameFigure(bounds: PreviewBounds) {
		if (!framing) return;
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
			fitPreviewBody(
				camera,
				bounds,
				engine.getRenderWidth() / engine.getRenderHeight(),
			);
		}
		camera.lowerRadiusLimit = frameHeight * 0.22;
		dirty = true;
	}
	const resize = new ResizeObserver(() => {
		const width = canvas.clientWidth;
		const height = canvas.clientHeight;
		const scale = Math.min(1, 960 / width, 640 / height);
		engine.setSize(Math.round(width * scale), Math.round(height * scale));
		if (framing) {
			refit = true;
			creatorFrame ??= {};
		}
		dirty = true;
	});
	if (capture) engine.setSize(canvas.width, canvas.height);
	else resize.observe(canvas);
	engine.runRenderLoop(() => {
		const now = performance.now();
		const elapsed = now - previousFrame;
		previousFrame = now;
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
			(clip && !still && speed) ||
			finishDraw
		) {
			if (group && !still && speed) {
				const span = group.to - group.from;
				const fps = group.targetedAnimations[0]?.animation.framePerSecond ?? 60;
				const pace = clip === "Run" ? 3.2 : 1.4;
				const rate =
					framing && locomotion(clip) && clip
						? (pace * span) /
							(gaitStride(clip) * (1.8 / figureHeight) * strideScale * fps)
						: 1;
				cursor = (cursor + (elapsed * fps * rate * speed) / 1000) % span;
				player.sample(group.from + cursor, elapsed);
			}
			let bounds: PreviewBounds | undefined;
			if (
				root &&
				asset &&
				(updatePlacement ||
					refit ||
					(framing && clip === "Idle" && !still && speed))
			) {
				// Measure the current skinned pose at zero root translation. The old
				// ankle delta depended on the last sampled pose and skipped sole motion.
				root.position.y = 0;
				const figure = root;
				const skeletons = asset.skeletons;
				levelFeet?.(() => {
					for (const skeleton of skeletons) skeleton.prepare(true);
					return measurePreviewFigure(figure, false, true).soles;
				});
				for (const skeleton of asset.skeletons) skeleton.prepare(true);
				bounds = measurePreviewFigure(root, refit || updatePlacement);
				groundOffset = -bounds.min.y / root.scaling.y;
				root.position.y = ground.position.y + groundOffset * root.scaling.y;
				bounds.min.y += root.position.y;
				bounds.max.y += root.position.y;
				updatePlacement = false;
			}
			if (refit && bounds) {
				frameFigure(bounds);
				refit = false;
			}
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
					shoulderWide: String(shape?.shoulderWide ?? 0),
					headStyle: visibleStyle(outfit.heads),
					hairStyle: visibleStyle(outfit.hairs),
					beardStyle: visibleStyle(outfit.beards),
				});
				if (import.meta.env.MODE === "browser-test") {
					if (root && framing === "body") {
						const drawnBounds = measurePreviewFigure(root, true, true);
						const groundError = (y: number) =>
							(Math.abs(y - ground.position.y) * 1.72) / figureHeight;
						canvas.dataset.geometry = JSON.stringify({
							groundError: groundError(drawnBounds.min.y),
							soleErrors: drawnBounds.soles.map(groundError),
							viewport: projectPreviewBounds(camera, drawnBounds),
						});
					}
					canvas.dataset.previewRevision = String(++previewRevision);
				}
				creatorFrame = undefined;
			}
			if (reportFrame) {
				const rate = group?.targetedAnimations[0]?.animation.framePerSecond;
				const frame = group ? group.from + cursor : undefined;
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
			player.select(undefined, false);
			group = undefined;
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
			shape = figureProportions(root, asset.animationGroups);
			for (const mesh of meshes) mesh.isPickable = false;
			const { min, max } = root.getHierarchyBoundingVectors(true, figureBody);
			const size = max.subtract(min);
			const radius = size.length() * 1.23;
			studioScale = 1;
			updatePlacement = false;
			groundOffset = -min.y;
			root.position.y = ground.position.y + groundOffset;
			levelFeet = shape && figureFeetLevel(root);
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
			figureHeight = size.y;
			if (framing) {
				head = root
					.getChildTransformNodes()
					.find(({ name }) => name === "head");
				creatorFrame = { ...creatorFrame, model: id, framing };
				refit = true;
			}
			if (reportFrame) addStudioHat(root, size.y);
			props = propNodes(root, 1.8 / size.y);
			outfit = outfitNodes(root);
			group = asset.animationGroups.find(({ name }) => name === "Idle");
			player.select(group, false);
			if (group) player.sample(group.from, 0);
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
					if (drawn && !capture) canvas.dataset.ready = "true";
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
				// A `shirt@tunic` or `pack+cloak` part follows its garment: list each garment once.
				garments: [
					...new Set(
						[...outfit.garments.keys()].map(
							(name) => name.split(/[@+]/)[0] ?? name,
						),
					),
					...previewWeapons(outfit),
				],
				heads: [...outfit.heads.keys()],
				hairs: [...outfit.hairs.keys()],
				beards: [...outfit.beards.keys()],
				proportions: Boolean(shape),
			};
		},
		play(name: string | undefined, holdPose = false) {
			const blend =
				!holdPose && Boolean(speed) && (locomotion(clip) || locomotion(name));
			// The Studio restarts a clip it re-selects while paused, as Babylon playback did.
			if (clip !== name || (reportFrame && !speed)) cursor = 0;
			clip = name;
			still = holdPose;
			if (framing) camera.inertia = still ? 0 : 0.9;
			// Tests and tools read which clip is playing.
			canvas.dataset.clip = name ?? "";
			group = asset?.animationGroups.find(
				(candidate) => candidate.name === name,
			);
			player.select(group, blend);
			if (group) {
				if (framing && name === "Idle") updatePlacement = true;
				if (still) cursor = (group.to - group.from) / 2;
				player.sample(group.from + cursor, 0, still);
			}
			dirty = true;
		},
		speed(ratio: number) {
			speed = ratio;
			dirty = true;
		},
		step() {
			if (!group) return;
			speed = 0;
			const span = group.to - group.from;
			cursor = cursor + 1 > span ? 0 : cursor + 1;
			player.sample(group.from + cursor, 0, true);
			dirty = true;
		},
		proportions(values: Proportions) {
			if (!shape) return;
			strideScale = values.height * values.legs;
			shape.apply(values, studioScale);
			updatePlacement = true;
			if (framing) {
				refit = true;
				creatorFrame ??= {};
			}
			dirty = true;
		},
		wear(worn: string[], head?: string, hair?: string, beard?: string) {
			wear(outfit, new Set(worn), head, hair, beard);
			updatePlacement = true;
			if (framing) {
				refit = true;
				creatorFrame ??= {};
			}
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
			root.scaling.scaleInPlace(ratio / studioScale);
			studioScale = ratio;
			root.position.y = ground.position.y + groundOffset * root.scaling.y;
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
			refit = true;
			dirty = true;
		},
		rotate(radians: number) {
			camera.inertialAlphaOffset = 0;
			camera.alpha += radians;
			if (framing) creatorFrame ??= {};
			dirty = true;
		},
		/** Where named nodes of the figure fall on the canvas, in CSS pixels. */
		anchors(names: readonly string[]) {
			if (anchorRoot !== root) {
				anchorRoot = root;
				anchorNodes = new Map(
					(root?.getChildTransformNodes(false) ?? []).map((node) => [
						node.name,
						node,
					]),
				);
			}
			const nodes = anchorNodes;
			// CSS pixels from the engine's own size: reading the canvas layout here would force a layout each frame.
			const scale = engine.getHardwareScalingLevel();
			const viewport = camera.viewport.toGlobal(
				engine.getRenderWidth() * scale,
				engine.getRenderHeight() * scale,
			);
			const transform = scene.getTransformMatrix();
			return names.map((name) => {
				const node = nodes.get(name);
				if (!node) return undefined;
				const { x, y } = Vector3.Project(
					node.getAbsolutePosition(),
					Matrix.IdentityReadOnly,
					transform,
					viewport,
				);
				return { x, y };
			});
		},
		/** The orbit angle, which a drag on the canvas changes. */
		turn: () => camera.alpha,
		/** Stops drawing and releases the engine and its GPU context. */
		dispose() {
			request++;
			resize.disconnect();
			engine.stopRenderLoop();
			engine.dispose();
			// A disposed engine leaves its context alive until the garbage collector runs: past 16, the browser
			// drops the oldest, which is the game's own, and its view goes white. Lose this one now.
			(canvas.getContext("webgl2") as WebGL2RenderingContext | null)
				?.getExtension("WEBGL_lose_context")
				?.loseContext();
		},
		hour(hour: number) {
			studioHour = hour;
			light(hour);
			if (framing) creatorFrame = { ...creatorFrame, hour: String(hour) };
			dirty = true;
		},
	};
}
