import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { CreateDisc } from "@babylonjs/core/Meshes/Builders/discBuilder.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import {
	HOURS_PER_DAY,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "../sim/game-clock";
import type { MapPoint } from "../sim/point";

const stainLimit = 80;
const dropCount = 8;
const life = HOURS_PER_DAY * SIMULATION_MILLISECONDS_PER_HOUR;
const gravity = 9;

/**
 * Blood on the field, drawn only: a short spray of drops where a blow lands, and stains on the ground that
 * fade over a game day. With reduced motion there is no spray, only the stains.
 */
export function regionBlood(
	scene: Scene,
	height: (x: number, y: number) => number,
) {
	const red = new StandardMaterial("blood", scene);
	red.diffuseColor = new Color3(0.35, 0.02, 0.02);
	red.specularColor = Color3.Black();
	red.alpha = 0.8;
	const stains: { mesh: Mesh; born: number; size: number }[] = [];
	const drops = Array.from({ length: dropCount * 3 }, () => {
		const mesh = CreateSphere(
			"blood-drop",
			{ diameter: 0.07, segments: 4 },
			scene,
		);
		mesh.material = red;
		mesh.isPickable = false;
		mesh.setEnabled(false);
		return { mesh, vx: 0, vy: 0, vz: 0, left: 0 };
	});
	let now = 0;
	let next = 0;
	return {
		/** A burst of drops from a body, a hand's breadth above the ground. */
		spray({ x, y }: MapPoint, reduced: boolean) {
			if (reduced) return;
			for (let index = 0; index < dropCount; index++) {
				const drop = drops[next++ % drops.length];
				if (!drop) continue;
				const angle = Math.random() * Math.PI * 2;
				const speed = 1 + Math.random() * 1.6;
				drop.mesh.position.set(x, height(x, y) + 0.9, y);
				drop.vx = Math.cos(angle) * speed;
				drop.vz = Math.sin(angle) * speed;
				drop.vy = 1.5 + Math.random() * 1.5;
				drop.left = 0.7;
				drop.mesh.setEnabled(true);
			}
		},
		/** A stain on the ground, `size` metres across; the oldest goes when there are too many. */
		stain({ x, y }: MapPoint, size: number) {
			let entry = stains.length >= stainLimit ? stains.shift() : undefined;
			if (!entry) {
				const mesh = CreateDisc(
					"blood-stain",
					{ radius: 0.5, tessellation: 12 },
					scene,
				);
				mesh.rotation.x = Math.PI / 2;
				mesh.material = red.clone("blood-stain");
				mesh.isPickable = false;
				entry = { mesh, born: now, size };
			}
			entry.born = now;
			entry.size = size;
			entry.mesh.position.set(x, height(x, y) + 0.02, y);
			entry.mesh.scaling.setAll(size);
			entry.mesh.setEnabled(true);
			stains.push(entry);
		},
		/** Moves the drops and fades the stains; `elapsed` is game milliseconds. */
		frame(elapsed: number) {
			const dt = Math.min(0.1, Math.max(0, (elapsed - now) / 1000));
			now = elapsed;
			for (const drop of drops) {
				if (drop.left <= 0) continue;
				drop.left -= dt;
				drop.vy -= gravity * dt;
				drop.mesh.position.x += drop.vx * dt;
				drop.mesh.position.y += drop.vy * dt;
				drop.mesh.position.z += drop.vz * dt;
				if (drop.left <= 0) drop.mesh.setEnabled(false);
			}
			for (const entry of [...stains]) {
				const age = (now - entry.born) / life;
				if (age >= 1) {
					entry.mesh.dispose();
					stains.splice(stains.indexOf(entry), 1);
				} else if (entry.mesh.material)
					entry.mesh.material.alpha = 0.8 * (1 - age);
			}
		},
	};
}
