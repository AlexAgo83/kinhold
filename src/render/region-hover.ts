import "@babylonjs/core/Layers/effectLayerSceneComponent.js";
import type { Ray } from "@babylonjs/core/Culling/ray.js";
import { SelectionOutlineLayer } from "@babylonjs/core/Layers/selectionOutlineLayer.js";
import { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";
import { bodyAt, type OnScreen } from "./body-shapes";
import { type Project, pawnPickRadius } from "./field-picking";

/** Who a hovered thing is to the player: the outline takes its colour from it. */
type Relation = "company" | "hostile" | "object";

/** What lies under the pointer: a key that names it, the meshes that make it up and who it is to the player. */
export type Hovered = {
	key: string;
	meshes: () => readonly unknown[];
	relation: Relation;
};

/**
 * One colour per relation, bright enough against grass and dusk alike, and apart from the cream selection
 * ring and the red ring of an inspected hostile.
 */
const colours: Record<Relation, Color3> = {
	company: Color3.FromHexString("#8fd8ff"),
	hostile: Color3.FromHexString("#ff6a4d"),
	object: Color3.FromHexString("#ffe9a8"),
};
/** The outline's width, in pixels of the render target, the same at any zoom. */
const thickness = 2;

/**
 * Lights up whatever interactive thing the pointer rests on (a character, a chest, loot, a bush).
 * `find` takes a point in CSS pixels on the canvas, or the id of the loot marker the pointer rests on;
 * nothing glows while a button is held.
 */
export function regionHover(
	canvas: HTMLCanvasElement,
	scene: Scene,
	find: (screen: MapPoint, marker?: string) => Hovered | undefined,
) {
	// One image-space contour round the whole silhouette, drawn only while something is hovered.
	const layer = new SelectionOutlineLayer("hover-outline", scene);
	layer.outlineThickness = thickness;
	let shown: string | undefined;
	// The outline hides behind what stands in front of it through a depth pass over the whole view, made
	// on the first hover and never stopped: about 185 draws a frame. Only depth of field needs it otherwise,
	// so it runs while something is hovered or while depth of field is on.
	scene.onBeforeRenderObservable.add(() => {
		const needed =
			shown !== undefined ||
			scene.postProcessRenderPipelineManager.supportedPipelines.some(
				(pipeline) =>
					pipeline instanceof DefaultRenderingPipeline &&
					pipeline.depthOfFieldEnabled,
			);
		for (const depth of Object.values(scene._depthRenderer ?? {}))
			depth.enabled = needed;
	});
	const clear = () => {
		if (!shown) return;
		layer.clearSelection();
		shown = undefined;
		canvas.style.cursor = "";
		delete canvas.dataset.hover;
		delete canvas.dataset.hoverMeshes;
	};
	document.addEventListener("pointermove", (event) => {
		if (event.buttons) return clear();
		const over = event.target instanceof Element ? event.target : undefined;
		const marker = over?.closest<HTMLElement>(".kf-loot-marker")?.dataset.loot;
		if (over !== canvas && !marker) return clear();
		const bounds = canvas.getBoundingClientRect();
		const found = find(
			{ x: event.clientX - bounds.left, y: event.clientY - bounds.top },
			marker,
		);
		if (found?.key === shown) return;
		clear();
		if (!found) return;
		const meshes = found
			.meshes()
			.filter(
				(mesh): mesh is AbstractMesh =>
					mesh instanceof AbstractMesh && !mesh.isDisposed(),
			);
		layer.outlineColor = colours[found.relation];
		layer.addSelection(meshes);
		shown = found.key;
		canvas.style.cursor = "pointer";
		canvas.dataset.hover = found.key;
		canvas.dataset.hoverMeshes = meshes
			.map((mesh) => mesh.getClassName())
			.join();
	});
	document.addEventListener("pointerleave", clear);
}

type Sources = {
	scene: Scene;
	members: {
		figure: TransformNode;
		marker(project: Project): { body: OnScreen };
	}[];
	project: Project;
	ray: (screen: MapPoint) => Ray;
	/** The ditchdogs and raiders: each one's body on screen (none once down for good), and its meshes. */
	dogs: {
		markers(): { body?: OnScreen }[];
		meshes(index: number): readonly unknown[];
	};
	loot: {
		picks(mesh: AbstractMesh): boolean;
		pick(mesh: AbstractMesh): string | undefined;
	};
	/** True for the ground and the horizon, which block the view of what lies behind them. */
	ground: (mesh: AbstractMesh) => boolean;
};

/** What the pointer rests on: a loot marker, the nearest body under it (member or hostile), or loot in the world. */
export function hoverTarget(
	screen: MapPoint,
	markerId: string | undefined,
	{ scene, members, project, ray, loot, ground, dogs }: Sources,
): Hovered | undefined {
	const lootMeshes = (id: string) => () =>
		scene.meshes.filter((mesh) => loot.pick(mesh) === id);
	if (markerId)
		return { key: markerId, meshes: lootMeshes(markerId), relation: "object" };
	const hostiles = dogs.markers().map(({ body }) => body);
	const index = bodyAt(
		screen,
		[...hostiles, ...members.map((member) => member.marker(project).body)],
		pawnPickRadius,
	);
	if (index >= 0 && index < hostiles.length)
		return {
			key: `dog-${index}`,
			meshes: () => dogs.meshes(index),
			relation: "hostile",
		};
	const member = members[index - hostiles.length];
	if (member)
		return {
			key: `member-${index - hostiles.length}`,
			meshes: () =>
				member.figure
					.getChildMeshes()
					.filter((mesh) => mesh.name !== "selection"),
			relation: "company",
		};
	const hit = scene.pickWithRay(
		ray(screen),
		(mesh) => loot.picks(mesh) || ground(mesh),
	);
	const id = hit?.pickedMesh ? loot.pick(hit.pickedMesh) : undefined;
	return id === undefined
		? undefined
		: { key: id, meshes: lootMeshes(id), relation: "object" };
}
