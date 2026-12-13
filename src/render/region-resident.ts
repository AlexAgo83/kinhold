import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { ResidentView } from "../sim/resident";
import { campfire } from "./campfire";
import { bodyOnScreen, type Project } from "./field-picking";
import type { fordPawnModels } from "./ford-pawns";
import { swimmerHeight, swimPose, swimSink, type Water } from "./swimmers";

/** What a resident wears: a shirt, braies and boots, as the raiders' plainest. */
const garments = new Set(["shirt", "braies", "ridingBoots"]);

/** What the render keeps of one resident: its node, its figure, its bed and the seed the figure was drawn from. */
type Figure = {
	node: TransformNode;
	pawn: ReturnType<ReturnType<typeof fordPawnModels>>;
	bed: TransformNode;
	seed: number;
};

/** What a view says on the canvas for the captures and browser tests. */
const readOut = (view: ResidentView, hour: number) => ({
	doing: view.doing,
	reason: view.reason,
	pose: view.pose,
	hour: Math.round(hour * 100) / 100,
	lit: view.lit,
	warmth: Math.round(view.needs.warmth),
	fatigue: Math.round(view.needs.fatigue),
	hunger: Math.round(view.needs.hunger),
	pack: view.pack,
	hurt: view.hurt,
	dead: view.dead,
	name: view.name,
	index: view.index,
	at: { x: Math.round(view.x * 10) / 10, y: Math.round(view.y * 10) / 10 },
});

/**
 * The residents on the field: each a man drawn from its seed with its own flat straw bed, round one fire (the company's
 * campfire's logs and flame). Reads out their state on the canvas for the captures and browser tests: `data-resident`
 * is the first one, `data-residents` all of them.
 */
export function regionResident(
	canvas: HTMLCanvasElement,
	scene: Scene,
	makePawn: ReturnType<typeof fordPawnModels>,
	height: (x: number, z: number) => number,
	/** Deep water: a resident in it swims at the surface (see `swimmers.ts`). */
	water?: Water,
) {
	const root = new TransformNode("residents", scene);
	const fire = campfire(scene, height);
	const figures = new Map<number, Figure>();
	let last = performance.now();
	function build(view: ResidentView): Figure {
		const node = new TransformNode(`resident ${view.index}`, scene);
		node.parent = root;
		const pawn = makePawn("raider", node, view.seed);
		pawn.dress(garments);
		const bed = new TransformNode(`resident bed ${view.index}`, scene);
		const straw = new StandardMaterial("resident straw", scene);
		straw.diffuseColor = new Color3(0.62, 0.5, 0.26);
		straw.specularColor = Color3.Black();
		const mat = CreateBox(
			"resident bed",
			{ width: 2, height: 0.08, depth: 0.9 },
			scene,
		);
		mat.material = straw;
		mat.position.y = 0.04;
		mat.parent = bed;
		return { node, pawn, bed, seed: view.seed };
	}
	const show = (
		views: readonly ResidentView[],
		hour: number,
		reduced: boolean,
	) => {
		const now = performance.now();
		const step = now - last;
		last = now;
		root.setEnabled(views.length > 0);
		const first = views[0];
		if (!first) {
			fire(undefined, false, hour);
			canvas.dataset.resident = "";
			canvas.dataset.residents = "[]";
			return;
		}
		for (const view of views) {
			let figure = figures.get(view.index);
			if (!figure || figure.seed !== view.seed) {
				figure?.node.dispose();
				figure?.bed.dispose();
				figure = build(view);
				figures.set(view.index, figure);
			}
			const before = figure.node.position.clone();
			const swim = swimmerHeight(
				view.dead ? undefined : water,
				height,
				view.x,
				view.y,
				swimSink.figure,
			);
			figure.node.position.set(view.x, swim.y, view.y);
			figure.node.rotation.y = view.heading;
			figure.bed.position.set(
				view.bed.x,
				height(view.bed.x, view.bed.y),
				view.bed.y,
			);
			// The bed lies along the line to the fire, the sleeper's head away from it.
			figure.bed.rotation.y =
				Math.atan2(view.fire.x - view.bed.x, view.fire.y - view.bed.y) +
				Math.PI / 2;
			const moved = Math.hypot(
				figure.node.position.x - before.x,
				figure.node.position.z - before.z,
			);
			figure.pawn.pose(
				swim.afloat ? swimPose(moved > 1e-4) : view.pose,
				step,
				reduced,
				moved,
			);
		}
		// One fire for the camp: it burns while any resident's burns.
		fire(
			first.fire,
			views.some((view) => view.lit),
			hour,
		);
		canvas.dataset.resident = JSON.stringify(readOut(first, hour));
		canvas.dataset.residents = JSON.stringify(
			views.map((view) => readOut(view, hour)),
		);
	};
	return {
		show,
		/** Every resident's body on screen, by its place in the camp, to pick one by clicking. */
		markers: (project: Project) =>
			root.isEnabled()
				? [...figures.entries()].map(([index, { node }]) => ({
						index,
						body: bodyOnScreen(
							scene,
							project,
							node.position,
							node.rotation.y,
							"man",
						),
					}))
				: [],
		/** The meshes of one resident's figure, which the hover outline draws round. */
		meshes: (index: number) => figures.get(index)?.node.getChildMeshes() ?? [],
		/** The head of the first resident, for the captures to point at. */
		head: () =>
			root.isEnabled() && figures.get(0)
				? (figures.get(0) as Figure).node.position.add(new Vector3(0, 1.1, 0))
				: undefined,
	};
}
