import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";

/**
 * The creator's face settings, each from -1 to 1 with 0 the face as modelled: shape (round to oval),
 * nose size, chin length, jaw width, eye spacing, mouth height and forehead height.
 */
export const faceShapeKeys = [
	"shape",
	"nose",
	"chin",
	"jaw",
	"eyes",
	"mouth",
	"forehead",
] as const;
export type FaceShape = Readonly<Partial<Record<string, number>>>;
type Values = Record<(typeof faceShapeKeys)[number], number>;

type Point = readonly [number, number, number];
/** Where one body's face patch sits, in the mesh's own space (glTF: y up, z forward). */
export type FaceLandmarks = {
	bottom: number;
	height: number;
	width: number;
	nose: Point;
};

/** The deformation reaches full strength this far from the seam with the scalp, which never moves. */
const SEAM = 0.02;
/** Eyes, beards and hair follow the face within the first distance of its surface, and not past the second. */
const NEAR = 0.012;
const FAR = 0.04;

const smooth = (t: number) => {
	const c = Math.max(0, Math.min(1, t));
	return c * c * (3 - 2 * c);
};
const bump = (squared: number, radius: number) =>
	Math.exp(-squared / (radius * radius));

/** Clamps every known setting to -1..1; anything else, a missing or broken value included, reads 0. */
export function faceValues(face: FaceShape | undefined): Values {
	const values = {} as Values;
	for (const key of faceShapeKeys) {
		const value = face?.[key];
		values[key] =
			typeof value === "number" && Number.isFinite(value)
				? Math.max(-1, Math.min(1, value))
				: 0;
	}
	return values;
}

/** Measures the face patch: all of a body's faces share it, only their painted textures differ. */
export function faceLandmarks(positions: ArrayLike<number>): FaceLandmarks {
	let bottom = Infinity;
	let top = -Infinity;
	let width = 0;
	let nose: Point = [0, 0, -Infinity];
	for (let i = 0; i < positions.length; i += 3) {
		const x = positions[i] ?? 0;
		const y = positions[i + 1] ?? 0;
		const z = positions[i + 2] ?? 0;
		bottom = Math.min(bottom, y);
		top = Math.max(top, y);
		width = Math.max(width, Math.abs(x));
		if (z > nose[2]) nose = [x, y, z];
	}
	return { bottom, height: top - bottom, width, nose };
}

/**
 * How far one point of the face moves. The feature heights are fractions of the patch, measured on
 * both bodies (mouth 0.235, eyes 0.63 of the height); amplitudes stay at a centimetre or less because the
 * features are painted in the texture, which the unchanged UVs carry along.
 */
export function faceOffset(
	x: number,
	y: number,
	z: number,
	face: FaceLandmarks,
	s: Values,
): Point {
	const at = (fraction: number) => face.bottom + fraction * face.height;
	const h = face.height;
	const [nx, ny, nz] = face.nose;
	let dx = 0;
	let dy = 0;
	let dz = 0;
	// Oval narrows the cheeks and jaw and drops the chin a little; round widens them.
	dx -= 0.16 * s.shape * x * bump((y - at(0.3)) ** 2, 0.3 * h);
	dy -= 0.01 * s.shape * bump((y - at(0.08)) ** 2, 0.15 * h);
	// The nose grows from a point behind its tip, so it lengthens and widens together.
	const nose =
		0.3 * s.nose * bump((x - nx) ** 2 + (y - ny) ** 2 + (z - nz) ** 2, 0.022);
	dx += nose * (x - nx);
	dy += nose * (y - ny - 0.005);
	dz += nose * (z - nz + 0.03);
	dy -= 0.014 * s.chin * bump(x * x + (y - at(0.08)) ** 2, 0.03);
	dx += 0.25 * s.jaw * x * bump((y - at(0.12)) ** 2, 0.12 * h);
	const eye = Math.abs(x) - 0.37 * face.width;
	dx +=
		Math.sign(x) *
		0.01 *
		s.eyes *
		bump(eye * eye + (y - at(0.63)) ** 2, 0.025);
	dy += 0.012 * s.mouth * bump(x * x * 0.5 + (y - at(0.235)) ** 2, 0.022);
	// A higher forehead lowers the brows toward the eyes.
	dy -= 0.012 * s.forehead * bump((y - at(0.74)) ** 2, 0.08 * h);
	return [dx, dy, dz];
}

function nearest(points: ArrayLike<number>, x: number, y: number, z: number) {
	let best = Infinity;
	for (let i = 0; i < points.length; i += 3)
		best = Math.min(
			best,
			((points[i] ?? 0) - x) ** 2 +
				((points[i + 1] ?? 0) - y) ** 2 +
				((points[i + 2] ?? 0) - z) ** 2,
		);
	return Math.sqrt(best);
}

/** How strongly each vertex follows the face: none at the seam, none far from the face surface. */
export function faceWeights(
	positions: ArrayLike<number>,
	seam: ArrayLike<number>,
	surface?: ArrayLike<number>,
) {
	const weights = new Float32Array(positions.length / 3);
	for (let v = 0; v < weights.length; v++) {
		const x = positions[3 * v] ?? 0;
		const y = positions[3 * v + 1] ?? 0;
		const z = positions[3 * v + 2] ?? 0;
		const reach = surface
			? 1 - smooth((nearest(surface, x, y, z) - NEAR) / (FAR - NEAR))
			: 1;
		weights[v] = reach && reach * smooth(nearest(seam, x, y, z) / SEAM);
	}
	return weights;
}

/** The face points that coincide with the scalp: the seam that keeps the head closed. */
export function faceSeam(face: ArrayLike<number>, scalp: ArrayLike<number>) {
	const key = (data: ArrayLike<number>, i: number) =>
		[0, 1, 2].map((d) => Math.round((data[i + d] ?? 0) * 1e4)).join();
	const onScalp = new Set<string>();
	for (let i = 0; i < scalp.length; i += 3) onScalp.add(key(scalp, i));
	const seam: number[] = [];
	for (let i = 0; i < face.length; i += 3)
		if (onScalp.has(key(face, i)))
			seam.push(face[i] ?? 0, face[i + 1] ?? 0, face[i + 2] ?? 0);
	return seam;
}

type FaceParts = {
	heads: ReadonlyMap<string, TransformNode>;
	hairs: ReadonlyMap<string, TransformNode>;
	beards: ReadonlyMap<string, TransformNode>;
	eyes?: TransformNode;
	scalp?: TransformNode;
};

const meshes = (node: TransformNode | undefined) =>
	node
		? [node, ...node.getChildMeshes(false)].filter(
				(mesh): mesh is Mesh =>
					mesh instanceof Mesh && mesh.getTotalVertices() > 0,
			)
		: [];
const positionsOf = (mesh: Mesh) =>
	mesh.getVerticesData(VertexBuffer.PositionKind) ?? [];

/** Each shaped mesh's modelled positions and weights, so a new setting starts from the model again. */
const shaped = new WeakMap<
	Mesh,
	{ base: Float32Array; weights: Float32Array; face: FaceLandmarks }
>();

/**
 * Shapes the chosen face, the eyes and the shown hair and beard from the creator's face settings. A
 * neutral face leaves untouched meshes alone, so figures without settings keep sharing their geometry.
 */
export function shapeFace(
	parts: FaceParts,
	head: string | undefined,
	face: FaceShape | undefined,
) {
	const values = faceValues(face);
	const neutral = faceShapeKeys.every((key) => values[key] === 0);
	const [patch] = meshes(head ? parts.heads.get(head) : undefined);
	const [scalp] = meshes(parts.scalp);
	if (!patch || !scalp) return;
	const followers = [
		...meshes(parts.eyes),
		...[...parts.hairs.values(), ...parts.beards.values()]
			.filter((node) => node.isEnabled(false))
			.flatMap(meshes),
	];
	let context: { face: FaceLandmarks; seam: number[] } | undefined;
	for (const mesh of [patch, ...followers]) {
		let entry = shaped.get(mesh);
		if (!entry) {
			if (neutral) continue;
			const faceBase = shaped.get(patch)?.base ?? positionsOf(patch);
			context ??= {
				face: faceLandmarks(faceBase),
				seam: faceSeam(faceBase, positionsOf(scalp)),
			};
			// Clones share their geometry with the source: give this figure its own before writing it.
			mesh.makeGeometryUnique();
			const base = Float32Array.from(positionsOf(mesh));
			entry = {
				base,
				weights: faceWeights(
					base,
					context.seam,
					mesh === patch ? undefined : faceBase,
				),
				face: context.face,
			};
			shaped.set(mesh, entry);
		}
		const { base, weights } = entry;
		const moved = Float32Array.from(base);
		for (let v = 0; v < weights.length; v++) {
			const weight = weights[v] ?? 0;
			if (!weight) continue;
			const i = 3 * v;
			const offset = faceOffset(
				base[i] ?? 0,
				base[i + 1] ?? 0,
				base[i + 2] ?? 0,
				entry.face,
				values,
			);
			for (let d = 0; d < 3; d++)
				moved[i + d] = (base[i + d] ?? 0) + (offset[d] ?? 0) * weight;
		}
		mesh.setVerticesData(VertexBuffer.PositionKind, moved);
	}
}
