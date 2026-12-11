import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { ResidentView } from "../sim/resident";
import { campfire } from "./campfire";
import type { fordPawnModels } from "./ford-pawns";

/** What a resident wears: a shirt, braies and boots, as the raiders' plainest. */
const garments = new Set(["shirt", "braies", "ridingBoots"]);

/**
 * The resident on the field: a man drawn from its seed, its own fire (the company's campfire's logs and flame) and a
 * flat straw bed by it. Reads out its state on the canvas for the captures and browser tests.
 */
export function regionResident(
	canvas: HTMLCanvasElement,
	scene: Scene,
	makePawn: ReturnType<typeof fordPawnModels>,
	height: (x: number, z: number) => number,
) {
	const node = new TransformNode("resident", scene);
	const fire = campfire(scene, height);
	let pawn: ReturnType<typeof makePawn> | undefined;
	let bed: TransformNode | undefined;
	let seed: number | undefined;
	let last = performance.now();
	function build(view: ResidentView) {
		pawn = makePawn("raider", node, view.seed);
		pawn.dress(garments);
		seed = view.seed;
		bed = new TransformNode("resident bed", scene);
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
	}
	const show = (
		view: ResidentView | undefined,
		hour: number,
		reduced: boolean,
	) => {
		const now = performance.now();
		const step = now - last;
		last = now;
		node.setEnabled(view !== undefined);
		if (!view) {
			fire(undefined, false, hour);
			canvas.dataset.resident = "";
			return;
		}
		if (!pawn || seed !== view.seed) build(view);
		const before = node.position.clone();
		node.position.set(view.x, height(view.x, view.y), view.y);
		node.rotation.y = view.heading;
		if (bed) {
			bed.position.set(view.bed.x, height(view.bed.x, view.bed.y), view.bed.y);
			// The bed lies along the line to the fire, the sleeper's head away from it.
			bed.rotation.y =
				Math.atan2(view.fire.x - view.bed.x, view.fire.y - view.bed.y) +
				Math.PI / 2;
		}
		fire(view.fire, view.lit, hour);
		const moved = Math.hypot(
			node.position.x - before.x,
			node.position.z - before.z,
		);
		pawn?.pose(view.pose, step, reduced, moved);
		canvas.dataset.resident = JSON.stringify({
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
			at: { x: Math.round(view.x * 10) / 10, y: Math.round(view.y * 10) / 10 },
		});
	};
	return {
		show,
		/** Its head, for the captures to point at. */
		head: () =>
			node.isEnabled() ? node.position.add(new Vector3(0, 1.1, 0)) : undefined,
	};
}
