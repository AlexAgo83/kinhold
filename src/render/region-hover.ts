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
type Relation = "company" | "resident" | "hostile" | "object";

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
	// A camp resident is a friend but not of the company: a green apart from the company blue and the hostile red.
	resident: Color3.FromHexString("#9be58a"),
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
	// Babylon otherwise puts its own default cursor back on the canvas at every pointer move.
	scene.doNotHandleCursors = true;
	const css = new Map<string, string>();
	const cursor = (kind: CursorKind) => {
		const key = `${kind}-${dark()}`;
		const value = css.get(key) ?? cursorCss(kind, dark());
		css.set(key, value);
		return value;
	};
	/** Sets the cursor on the canvas, and the plain arrow over the HUD (region-hud.css reads `--kf-cursor`). */
	const show = (kind: CursorKind) => {
		canvas.style.cursor = cursor(kind);
		canvas.dataset.cursor = kind;
		document.documentElement.style.setProperty(
			"--kf-cursor",
			cursor("default"),
		);
	};
	show("move");
	const clear = () => {
		show("move");
		if (!shown) return;
		layer.clearSelection();
		shown = undefined;
		delete canvas.dataset.hover;
		delete canvas.dataset.hoverMeshes;
	};
	document.addEventListener("pointermove", (event) => {
		if (event.buttons) return clear();
		const over = event.target instanceof Element ? event.target : undefined;
		const markerElement = over?.closest<HTMLElement>(".kf-loot-marker");
		const marker = markerElement?.dataset.loot;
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
		show(found.cursor);
		// A loot marker is an element over the canvas: it shows the same picture, not the system hand.
		if (markerElement) markerElement.style.cursor = cursor(found.cursor);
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
	/** The roster index of the member the player controls: right-clicking it is a plain move. */
	leader(): number;
	project: Project;
	ray: (screen: MapPoint) => Ray;
	/** The ditchdogs and raiders: each one's body on screen (none once down for good), and its meshes. */
	dogs: {
		markers(): { body?: OnScreen }[];
		meshes(index: number): readonly unknown[];
	};
	/** The camp's residents: each one's body on screen by its place in the camp, and its meshes. */
	residents: {
		markers(): { index: number; body: OnScreen }[];
		meshes(index: number): readonly unknown[];
	};
	loot: {
		picks(mesh: AbstractMesh): boolean;
		pick(mesh: AbstractMesh): string | undefined;
		kind(id: string): LootKind | undefined;
		plantAt(screen: MapPoint, project: Project): string | undefined;
	};
	/** True for the ground and the horizon, which block the view of what lies behind them. */
	ground: (mesh: AbstractMesh) => boolean;
};

/** What the pointer rests on: a loot marker, the nearest body under it (member or hostile), or loot in the world. */
export function hoverTarget(
	screen: MapPoint,
	markerId: string | undefined,
	{
		scene,
		members,
		leader,
		project,
		ray,
		loot,
		ground,
		dogs,
		residents,
	}: Sources,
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
	const folk = residents.markers();
	const index = bodyAt(
		screen,
		[
			...hostiles,
			...members.map((member) => member.marker(project).body),
			...folk.map(({ body }) => body),
		],
		pawnPickRadius,
	);
	const resident = folk[index - hostiles.length - members.length];
	if (resident)
		return {
			key: `resident-${resident.index}`,
			meshes: () => residents.meshes(resident.index),
			relation: "resident",
			cursor: allyCursor(false),
		};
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
			cursor:
				index - hostiles.length === leader()
					? "move"
					: allyCursor(member.down()),
		};
	const hit = scene.pickWithRay(
		ray(screen),
		(mesh) => loot.picks(mesh) || ground(mesh),
	);
	const id =
		(hit?.pickedMesh ? loot.pick(hit.pickedMesh) : undefined) ??
		loot.plantAt(screen, project);
	return id === undefined
		? undefined
		: {
				key: id,
				meshes: lootMeshes(id),
				relation: "object",
				cursor: lootCursor(loot.kind(id)),
			};
}
