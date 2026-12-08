import "@babylonjs/core/Layers/effectLayerSceneComponent.js";
import type { Ray } from "@babylonjs/core/Culling/ray.js";
import { SelectionOutlineLayer } from "@babylonjs/core/Layers/selectionOutlineLayer.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";
import { bodyAt, type OnScreen } from "./body-shapes";
import { allyCursor, type CursorKind, cursorCss, lootCursor } from "./cursors";
import { type Project, pawnPickRadius } from "./field-picking";
import type { LootKind } from "./region-loot";

/** Who a hovered thing is to the player: the outline takes its colour from it. */
type Relation = "company" | "hostile" | "object";

/** What lies under the pointer: a key that names it, the meshes that make it up and who it is to the player. */
export type Hovered = {
	key: string;
	meshes: () => readonly unknown[];
	relation: Relation;
	/** The cursor that tells what a click does here. */
	cursor: CursorKind;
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
	const dark = () => document.documentElement.dataset.theme === "dusk";
	canvas.style.cursor = cursorCss("move", dark());
	const clear = () => {
		if (!shown) return;
		layer.clearSelection();
		shown = undefined;
		canvas.style.cursor = cursorCss("move", dark());
		canvas.dataset.cursor = "move";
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
		canvas.style.cursor = cursorCss(found.cursor, dark());
		canvas.dataset.cursor = found.cursor;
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
		/** Whether the member lies on the ground. */
		down(): boolean;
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
		kind(id: string): LootKind | undefined;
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
		return {
			key: markerId,
			meshes: lootMeshes(markerId),
			relation: "object",
			cursor: lootCursor(loot.kind(markerId)),
		};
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
			cursor: "attack",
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
			cursor: allyCursor(member.down()),
		};
	const hit = scene.pickWithRay(
		ray(screen),
		(mesh) => loot.picks(mesh) || ground(mesh),
	);
	const id = hit?.pickedMesh ? loot.pick(hit.pickedMesh) : undefined;
	return id === undefined
		? undefined
		: {
				key: id,
				meshes: lootMeshes(id),
				relation: "object",
				cursor: lootCursor(loot.kind(id)),
			};
}
