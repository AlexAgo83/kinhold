import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { Dog } from "../sim/pack";
import type { fordPawnModels } from "./ford-pawns";

const mange = Color3.FromHexString("#6b5238");

/** The ditchdog pack on the field: wolf models tinted mangy brown, one per dog, following the pack's state. */
export function regionPack(
	canvas: HTMLCanvasElement,
	scene: Scene,
	makePawn: ReturnType<typeof fordPawnModels>,
	height: (x: number, y: number) => number,
) {
	const bodies: { node: TransformNode; pawn: ReturnType<typeof makePawn> }[] =
		[];
	let last = 0;
	function add(index: number) {
		const node = new TransformNode(`ditchdog-${index}`, scene);
		const pawn = makePawn("wolf", node, 7000 + index);
		for (const mesh of node.getChildMeshes()) {
			if (!(mesh instanceof Mesh) || !mesh.material) continue;
			const tinted = mesh.material.clone(`${mesh.material.name}-mange`);
			if (tinted && "albedoColor" in tinted)
				(tinted as { albedoColor: Color3 }).albedoColor = mange;
			else if (tinted && "diffuseColor" in tinted)
				(tinted as { diffuseColor: Color3 }).diffuseColor = mange;
			if (tinted) mesh.material = tinted;
		}
		bodies[index] = { node, pawn };
	}
	return {
		/** Places the dogs and plays the clip of their state; `elapsed` is game milliseconds. */
		sync(dogs: readonly Dog[], elapsed: number, reduced: boolean) {
			// The dogs' states let the browser tests follow a fight.
			canvas.dataset.pack = JSON.stringify(dogs.map(({ state }) => state));
			const step = Math.max(0, elapsed - last);
			last = elapsed;
			dogs.forEach((dog, index) => {
				if (!bodies[index]) add(index);
				const body = bodies[index];
				if (!body) return;
				body.node.setEnabled(dog.state !== "gone");
				const before = body.node.position.clone();
				body.node.position.set(dog.x, height(dog.x, dog.y), dog.y);
				body.node.rotation.y = dog.heading;
				const moved = Math.hypot(
					body.node.position.x - before.x,
					body.node.position.z - before.z,
				);
				const pose =
					dog.state === "dead"
						? "down"
						: dog.state === "bite"
							? "strike"
							: dog.state === "chase" || dog.state === "flee"
								? "run"
								: "idle";
				body.pawn.pose(pose, step / 1000, reduced, moved);
			});
		},
	};
}
