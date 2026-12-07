import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";

const stainLimit = 80;
const burstSize = 8;
const dropLimit = burstSize * 3;
const maxDiameter = 1.35;
const mergeDistance = 0.45;
const segments = 12;
const spreadInterval = 80;
const groundOffset = 0.025;

// An irregular outline shared by the small ground patches.
const outline = Array.from({ length: segments }, (_, index) => {
	const angle = (index / segments) * Math.PI * 2;
	const radius = 0.44 + Math.sin(index * 2.4) * 0.06;
	return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
});

type Stain = {
	mesh: Mesh;
	vertices: Float32Array;
	deposited: number;
	spreadAt: number;
	life: number;
	diameter: number;
	target: number;
};

type Drop = {
	mesh: Mesh;
	vx: number;
	vy: number;
	vz: number;
	left: number;
};

/** A capped, scene-local pool of sprays and ground stains. */
export function regionBlood(
	scene: Scene,
	height: (x: number, y: number) => number,
) {
	const red = new StandardMaterial("blood", scene);
	red.diffuseColor = new Color3(0.35, 0.02, 0.02);
	red.specularColor = Color3.Black();
	const stains: Stain[] = [];
	const drops: Drop[] = [];
	let now = 0;
	let reduced = false;
	let nextDrop = 0;

	function makeStain(): Stain {
		const mesh = new Mesh("blood-stain", scene);
		mesh.material = red;
		mesh.isPickable = false;
		const vertices = new Float32Array((segments + 1) * 3);
		const data = new VertexData();
		data.positions = vertices;
		data.normals = vertices.map((_, index) => Number(index % 3 === 1));
		data.indices = outline.flatMap((_, index) => [
			0,
			index + 1,
			((index + 1) % segments) + 1,
		]);
		data.applyToMesh(mesh, true);
		const stain = {
			mesh,
			vertices,
			deposited: 0,
			spreadAt: 0,
			life: 0,
			diameter: 0,
			target: 0,
		};
		stains.push(stain);
		return stain;
	}

	function resize(stain: Stain, diameter: number) {
		const { mesh, vertices } = stain;
		const { x, y, z } = mesh.position;
		outline.forEach((offset, index) => {
			const dx = offset.x * diameter;
			const dz = offset.y * diameter;
			const start = (index + 1) * 3;
			vertices[start] = dx;
			vertices[start + 1] = height(x + dx, z + dz) + groundOffset - y;
			vertices[start + 2] = dz;
		});
		mesh.updateVerticesData(VertexBuffer.PositionKind, vertices, true);
		stain.diameter = diameter;
		stain.spreadAt = now;
	}

	function makeDrop(): Drop {
		const mesh = CreateSphere(
			"blood-drop",
			{ diameter: 0.07, segments: 4 },
			scene,
		);
		mesh.material = red;
		mesh.isPickable = false;
		return { mesh, vx: 0, vy: 0, vz: 0, left: 0 };
	}

	return {
		spray({ x, y }: MapPoint, bodyHeight: number) {
			if (reduced) return;
			const start = height(x, y) + bodyHeight;
			for (let index = 0; index < burstSize; index++) {
				const slot = nextDrop++ % dropLimit;
				const drop = drops[slot] ?? makeDrop();
				drops[slot] = drop;
				const angle = Math.random() * Math.PI * 2;
				const speed = 1.5 + Math.random() * 2;
				drop.mesh.position.set(x, start, y);
				drop.vx = Math.cos(angle) * speed;
				drop.vz = Math.sin(angle) * speed;
				drop.vy = 1 + Math.random() * 2;
				drop.left = 0.24;
				drop.mesh.setEnabled(true);
			}
		},
		/** A nearby deposit adds to the puddle and restarts its fade. */
		stain({ x, y }: MapPoint, diameter: number, life: number) {
			const nearby = stains.find(
				({ mesh }) =>
					mesh.isEnabled() &&
					Math.hypot(x - mesh.position.x, y - mesh.position.z) < mergeDistance,
			);
			const stain =
				nearby ??
				stains.find(({ mesh }) => !mesh.isEnabled()) ??
				(stains.length < stainLimit
					? makeStain()
					: stains.reduce((oldest, entry) =>
							entry.deposited < oldest.deposited ? entry : oldest,
						));
			if (!nearby) {
				stain.mesh.position.set(x, height(x, y) + groundOffset, y);
				stain.target = diameter;
				resize(stain, Math.min(0.25, diameter));
			} else {
				if (stain.diameter >= stain.target) stain.spreadAt = now;
				stain.target = Math.min(
					maxDiameter,
					Math.hypot(stain.target, diameter),
				);
			}
			stain.deposited = now;
			stain.life = life;
			stain.mesh.visibility = 0.8;
			stain.mesh.setEnabled(true);
		},
		/** Advances the effects in game milliseconds, including across time jumps. */
		frame(elapsed: number, motionReduced: boolean) {
			const seconds = Math.max(0, elapsed - now) / 1000;
			now = elapsed;
			reduced = motionReduced;
			for (const drop of drops) {
				if (drop.left <= 0) continue;
				drop.left -= seconds;
				const at = drop.mesh.position;
				if (reduced || drop.left <= 0 || at.y <= height(at.x, at.z)) {
					drop.left = 0;
					drop.mesh.setEnabled(false);
					continue;
				}
				at.x += drop.vx * seconds;
				at.y += (drop.vy - 12 * seconds) * seconds;
				at.z += drop.vz * seconds;
				drop.vy -= 24 * seconds;
			}
			for (const stain of stains) {
				if (!stain.mesh.isEnabled()) continue;
				const age = elapsed - stain.deposited;
				if (age >= stain.life) {
					stain.mesh.setEnabled(false);
					continue;
				}
				stain.mesh.visibility = 0.8 * (1 - age / stain.life);
				if (
					stain.diameter < stain.target &&
					now - stain.spreadAt >= spreadInterval
				) {
					const spread = (now - stain.spreadAt) / 2000;
					resize(stain, Math.min(stain.target, stain.diameter + spread));
				}
			}
		},
	};
}
