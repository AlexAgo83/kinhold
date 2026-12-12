import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";
import { faceGround } from "./world-handedness";

const stainLimit = 80;
const trailLimit = 48;
const trailSpacing = 0.85;
const trailLife = 9500;
const poolInterval = 650;
const poolLife = 26_000;
const maxTrailSteps = 6;
const maxTravelPerMs = 0.02;
const burstSize = 8;
const dropLimit = burstSize * 3;
const maxDiameter = 1.35;
const mergeDistance = 0.45;
const segments = 12;
const vertexCount = 1 + segments * 2;
const innerRadius = 0.79;
const spreadInterval = 80;
const groundOffset = 0.025;

// An irregular outline shared by the small ground patches.
const outline = Array.from({ length: segments }, (_, index) => {
	const angle = (index / segments) * Math.PI * 2;
	const radius = 0.44 + Math.sin(index * 2.4) * 0.08;
	return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
});

const stainNames = {
	stain: "blood-stain",
	pool: "blood-pool",
	trail: "blood-trail",
};
type StainKind = keyof typeof stainNames;

const patchNormals = Float32Array.from(
	{ length: vertexCount * 3 },
	(_, index) => Number(index % 3 === 1),
);
const patchColors = Float32Array.from(
	{ length: vertexCount * 4 },
	(_, index) => {
		const onEdge = index >= 4 && index < (segments + 1) * 4;
		return onEdge && index % 4 === 3 ? 0.06 : 1;
	},
);
const patchIndices = outline.flatMap((_, index) => {
	const outer = index + 1;
	const next = ((index + 1) % segments) + 1;
	const inner = outer + segments;
	const nextInner = next + segments;
	return [0, inner, nextInner, inner, outer, next, inner, next, nextInner];
});

type Stain = {
	kind: StainKind;
	mesh: Mesh;
	vertices: Float32Array;
	deposited: number;
	spreadAt: number;
	life: number;
	diameter: number;
	target: number;
};

type Bleeder = {
	x: number;
	y: number;
	time: number;
	untilMark: number;
	nextPool: number;
	mark: number;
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
	red.diffuseColor = new Color3(0.24, 0.012, 0.012);
	red.emissiveColor = new Color3(0.028, 0.002, 0.002);
	red.specularColor = Color3.Black();
	const stains: Stain[] = [];
	const trails: Stain[] = [];
	const drops: Drop[] = [];
	const bleeders: (Bleeder | undefined)[] = [];
	const min = new Vector3();
	const max = new Vector3();
	let now = 0;
	let reduced = false;
	let nextDrop = 0;

	function makeStain(kind: StainKind): Stain {
		const mesh = faceGround(new Mesh(stainNames[kind], scene));
		mesh.material = red;
		mesh.isPickable = false;
		mesh.hasVertexAlpha = true;
		const vertices = new Float32Array(vertexCount * 3);
		const data = new VertexData();
		data.positions = vertices;
		data.normals = patchNormals;
		data.colors = patchColors;
		data.indices = patchIndices;
		data.applyToMesh(mesh, true);
		return {
			kind,
			mesh,
			vertices,
			deposited: 0,
			spreadAt: 0,
			life: 0,
			diameter: 0,
			target: 0,
		};
	}

	function resize(stain: Stain, diameter: number, alongX = 1, alongZ = 0) {
		const { mesh, vertices, kind } = stain;
		const { x, y, z } = mesh.position;
		min.set(0, 0, 0);
		max.set(0, 0, 0);
		const trail = kind === "trail";
		const width = trail ? 0.37 : kind === "pool" ? 0.85 : 1;
		let vertex = 3;
		for (const offset of outline) {
			const along = offset.x * diameter * (trail && offset.x < 0 ? 1.35 : 1);
			const across = offset.y * diameter * width;
			const dx = alongX * along - alongZ * across;
			const dz = alongZ * along + alongX * across;
			const dy = height(x + dx, z + dz) + groundOffset - y;
			vertices[vertex] = dx;
			vertices[vertex + 1] = dy;
			vertices[vertex + 2] = dz;
			const inner = vertex + segments * 3;
			vertices[inner] = dx * innerRadius;
			vertices[inner + 1] = dy * innerRadius;
			vertices[inner + 2] = dz * innerRadius;
			vertex += 3;
			min.minimizeInPlaceFromFloats(dx, dy, dz);
			max.maximizeInPlaceFromFloats(dx, dy, dz);
		}
		mesh.updateVerticesData(VertexBuffer.PositionKind, vertices);
		mesh.getBoundingInfo().reConstruct(min, max, mesh.computeWorldMatrix());
		stain.diameter = diameter;
		stain.spreadAt = now;
	}

	function deposit(
		kind: StainKind,
		x: number,
		z: number,
		diameter: number,
		life: number,
		alongX = 1,
		alongZ = 0,
	) {
		const pool = kind === "trail" ? trails : stains;
		const limit = kind === "trail" ? trailLimit : stainLimit;
		let nearby: Stain | undefined;
		let available: Stain | undefined;
		let oldest: Stain | undefined;
		for (const entry of pool) {
			if (!entry.mesh.isEnabled()) {
				available ??= entry;
				continue;
			}
			if (!oldest || entry.deposited < oldest.deposited) oldest = entry;
			if (
				kind !== "trail" &&
				entry.kind === kind &&
				Math.hypot(x - entry.mesh.position.x, z - entry.mesh.position.z) <
					mergeDistance
			) {
				nearby = entry;
				break;
			}
		}
		let stain = nearby ?? available;
		if (!stain) {
			if (pool.length < limit || !oldest) {
				stain = makeStain(kind);
				pool.push(stain);
			} else {
				stain = oldest;
			}
		}
		stain.kind = kind;
		stain.mesh.name = stainNames[kind];
		if (nearby) {
			if (stain.diameter >= stain.target) stain.spreadAt = now;
			stain.target = Math.min(maxDiameter, Math.hypot(stain.target, diameter));
			if (reduced && stain.diameter < stain.target) resize(stain, stain.target);
		} else {
			stain.mesh.position.set(x, height(x, z) + groundOffset, z);
			stain.target = diameter;
			const initial = kind === "pool" ? 0.32 : 0.25;
			resize(
				stain,
				reduced || kind === "trail" ? diameter : Math.min(initial, diameter),
				alongX,
				alongZ,
			);
		}
		stain.deposited = now;
		stain.life = life;
		stain.mesh.visibility = 0.8;
		stain.mesh.setEnabled(true);
		return stain;
	}

	function ageStains(pool: Stain[]) {
		for (const stain of pool) {
			if (!stain.mesh.isEnabled()) continue;
			const age = now - stain.deposited;
			if (age >= stain.life) {
				stain.mesh.setEnabled(false);
				continue;
			}
			stain.mesh.visibility = reduced ? 0.8 : 0.8 * (1 - age / stain.life);
			if (
				stain.diameter < stain.target &&
				(reduced || now - stain.spreadAt >= spreadInterval)
			) {
				const spread = (now - stain.spreadAt) / 2000;
				resize(
					stain,
					reduced
						? stain.target
						: Math.min(stain.target, stain.diameter + spread),
				);
			}
		}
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
		/** A nearby impact adds to the puddle and restarts its fade. */
		stain({ x, y }: MapPoint, diameter: number, life: number) {
			deposit("stain", x, y, diameter, life);
		},
		/** Samples an open wound at its simulation position after advancing the clock. */
		bleeding(index: number, at: MapPoint | undefined) {
			const source = bleeders[index];
			if (!at) {
				if (source) source.time = -Infinity;
				return;
			}
			const { x, y } = at;
			if (!source) {
				bleeders[index] = {
					x,
					y,
					time: now,
					untilMark: trailSpacing,
					nextPool: now + poolInterval,
					mark: 0,
				};
				return;
			}
			if (now === source.time) return;
			const dx = x - source.x;
			const dz = y - source.y;
			const distance = Math.hypot(dx, dz);
			const dt = now - source.time;
			if (
				!Number.isFinite(dt) ||
				dt < 0 ||
				distance > 3 + dt * maxTravelPerMs
			) {
				// A new wound or a discontinuity starts a fresh track.
				source.untilMark = trailSpacing;
				source.nextPool = now + poolInterval;
				source.mark = 0;
			} else if (distance > 0) {
				const alongX = dx / distance;
				const alongZ = dz / distance;
				const marks = Math.max(
					0,
					1 + Math.floor((distance - source.untilMark) / trailSpacing),
				);
				// At fast game speeds, keep the most recent marks on a long step.
				for (
					let mark = Math.max(0, marks - maxTrailSteps);
					mark < marks;
					mark++
				) {
					const along = source.untilMark + mark * trailSpacing;
					const deposited = source.time + (along / distance) * dt;
					if (now - deposited >= trailLife) continue;
					const ordinal = source.mark + mark;
					const side = ordinal % 2 === 0 ? 0.08 : -0.08;
					const size = 0.34 + 0.045 * (ordinal % 3);
					const trail = deposit(
						"trail",
						source.x + alongX * along - alongZ * side,
						source.y + alongZ * along + alongX * side,
						size,
						trailLife,
						alongX,
						alongZ,
					);
					trail.deposited = deposited;
					if (!reduced)
						trail.mesh.visibility = 0.8 * (1 - (now - deposited) / trailLife);
				}
				source.mark += marks;
				source.untilMark += marks * trailSpacing - distance;
				source.nextPool = now + poolInterval;
			} else if (now >= source.nextPool) {
				const deposits = 1 + Math.floor((now - source.nextPool) / poolInterval);
				source.nextPool += deposits * poolInterval;
				deposit(
					"pool",
					x,
					y,
					Math.min(maxDiameter, 0.43 * Math.sqrt(deposits)),
					poolLife,
				);
			}
			source.x = x;
			source.y = y;
			source.time = now;
		},

		/** Advances the effects in game milliseconds, including across time jumps. */
		frame(elapsed: number, motionReduced: boolean) {
			if (elapsed === now && motionReduced === reduced) return;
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
			ageStains(stains);
			ageStains(trails);
		},
	};
}
