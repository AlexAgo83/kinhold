/**
 * Skin layers painted into a figure's skin textures: freckles, a scar and body hair. Each texel is first
 * placed on the body (its point in the mesh space of the figure files: metres, y up, +z the front, arms
 * along x in the rest pose), so a pattern crosses the seams of the texture whole and follows the face
 * sliders, which move vertices and keep their UVs. Pure arithmetic: no Babylon, no randomness.
 */

/** The layers a person may carry; a missing one is not drawn. Densities run from 1 to 3. */
export type SkinLayers = {
	freckles?: number;
	scar?: "face" | "arm" | "torso";
	bodyHair?: number;
};

/** One mesh drawn with a texture: positions and UVs per vertex, three indices per triangle. */
export type SurfacePiece = {
	positions: ArrayLike<number>;
	uvs: ArrayLike<number>;
	indices: ArrayLike<number>;
};

/** Where the head sits, from its mesh: the layers are placed from it. */
export type HeadFrame = { bottom: number; top: number; front: number };

/** Each texel's point on the body, three numbers per texel in texture row order, NaN where nothing lands. */
export function surfaceMap(
	pieces: readonly SurfacePiece[],
	width: number,
	height: number,
) {
	const map = new Float32Array(width * height * 3).fill(Number.NaN);
	for (const { positions, uvs, indices } of pieces)
		for (let t = 0; t + 2 < indices.length; t += 3) {
			const v = [indices[t] ?? 0, indices[t + 1] ?? 0, indices[t + 2] ?? 0];
			const u = v.map((i) => (uvs[2 * i] ?? 0) * width - 0.5);
			const w = v.map((i) => (uvs[2 * i + 1] ?? 0) * height - 0.5);
			const [u0 = 0, u1 = 0, u2 = 0] = u;
			const [w0 = 0, w1 = 0, w2 = 0] = w;
			const area = (u1 - u0) * (w2 - w0) - (u2 - u0) * (w1 - w0);
			if (!area) continue;
			const x0 = Math.max(0, Math.floor(Math.min(u0, u1, u2)));
			const x1 = Math.min(width - 1, Math.ceil(Math.max(u0, u1, u2)));
			const y0 = Math.max(0, Math.floor(Math.min(w0, w1, w2)));
			const y1 = Math.min(height - 1, Math.ceil(Math.max(w0, w1, w2)));
			for (let y = y0; y <= y1; y++)
				for (let x = x0; x <= x1; x++) {
					const b1 = ((x - u0) * (w2 - w0) - (u2 - u0) * (y - w0)) / area;
					const b2 = ((u1 - u0) * (y - w0) - (x - u0) * (w1 - w0)) / area;
					const b0 = 1 - b1 - b2;
					// A little past the edges, so the seams are covered too.
					if (b0 < -0.02 || b1 < -0.02 || b2 < -0.02) continue;
					const at = 3 * (y * width + x);
					for (let c = 0; c < 3; c++)
						map[at + c] =
							b0 * (positions[3 * (v[0] ?? 0) + c] ?? 0) +
							b1 * (positions[3 * (v[1] ?? 0) + c] ?? 0) +
							b2 * (positions[3 * (v[2] ?? 0) + c] ?? 0);
				}
		}
	return map;
}

/** A number in [0, 1) for integer cell coordinates and a salt, the same on every machine. */
function hash(x: number, y: number, z: number, salt: number) {
	let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
	h = Math.imul(h ^ Math.imul(z, 2147483647) ^ salt, 1274126177);
	h ^= h >>> 13;
	h = Math.imul(h, 1103515245);
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const ramp = (a: number, b: number, t: number) => {
	const c = Math.max(0, Math.min(1, (t - a) / (b - a)));
	return c * c * (3 - 2 * c);
};

/** Distance from a point to the segment a–b, all in two dimensions. */
function segment(
	px: number,
	py: number,
	ax: number,
	ay: number,
	bx: number,
	by: number,
) {
	const dx = bx - ax;
	const dy = by - ay;
	const t = Math.max(
		0,
		Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)),
	);
	return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** How much freckle covers a point of the face: dots on the nose and cheeks, thicker over the nose. */
function freckle(
	x: number,
	y: number,
	z: number,
	head: HeadFrame,
	density: number,
) {
	const height = head.top - head.bottom;
	const level = (y - head.bottom) / height;
	const zone =
		ramp(0.3, 0.42, level) *
		(1 - ramp(0.56, 0.64, level)) *
		ramp(head.front - 0.06, head.front - 0.035, z) *
		(1 - ramp(0.045, 0.06, Math.abs(x)));
	if (zone <= 0) return 0;
	const cell = 0.0032;
	const cx = Math.floor(x / cell);
	const cy = Math.floor(y / cell);
	const cz = Math.floor(z / cell);
	const chance = [0, 0.22, 0.38, 0.55][density] ?? 0.38;
	let dot = 0;
	for (let i = -1; i <= 1; i++)
		for (let j = -1; j <= 1; j++)
			for (let k = -1; k <= 1; k++) {
				const gx = cx + i;
				const gy = cy + j;
				const gz = cz + k;
				if (hash(gx, gy, gz, 11) > chance) continue;
				const radius = cell * (0.28 + 0.24 * hash(gx, gy, gz, 12));
				const d = Math.hypot(
					x - (gx + hash(gx, gy, gz, 13)) * cell,
					y - (gy + hash(gx, gy, gz, 14)) * cell,
					z - (gz + hash(gx, gy, gz, 15)) * cell,
				);
				dot = Math.max(
					dot,
					(1 - ramp(radius * 0.6, radius, d)) *
						(0.55 + 0.45 * hash(gx, gy, gz, 16)),
				);
			}
	return dot * zone;
}

/**
 * How much scar covers a point: one healed cut, seen from the front, across the left cheek, the left
 * forearm or the chest and belly. Its middle is the pale line; the returned edge darkens around it.
 */
function scar(
	kind: NonNullable<SkinLayers["scar"]>,
	x: number,
	y: number,
	z: number,
	head: HeadFrame,
) {
	const height = head.top - head.bottom;
	let d = Number.POSITIVE_INFINITY;
	let facing = 0;
	if (kind === "face") {
		const b = head.bottom;
		d = segment(x, y, 0.042, b + 0.56 * height, 0.056, b + 0.36 * height);
		facing = ramp(head.front - 0.075, head.front - 0.05, z);
	} else if (kind === "arm") {
		// The left forearm seen from above, the cut running along the arm.
		// The arms stretch along x, about 0.14 below the head and 0.07 behind its middle.
		const arm = head.bottom - 0.14;
		d = segment(x, z, 0.45, -0.085, 0.57, -0.06);
		facing = ramp(arm, arm + 0.02, y);
	} else {
		const b = head.bottom;
		d = segment(x, y, 0.09, b - 0.1, -0.06, b - 0.36);
		facing = ramp(0, 0.03, z);
	}
	const line = (1 - ramp(0.0011, 0.0026, d)) * facing;
	const edge = (1 - ramp(0.0026, 0.0055, d)) * facing - line;
	return { line, edge: Math.max(0, edge) };
}

/** Smooth value noise in [0, 1) on the integer lattice, the same on every machine. */
function noise(x: number, y: number, z: number, salt: number) {
	const ix = Math.floor(x);
	const iy = Math.floor(y);
	const iz = Math.floor(z);
	const fx = ramp(0, 1, x - ix);
	const fy = ramp(0, 1, y - iy);
	const fz = ramp(0, 1, z - iz);
	const mix = (a: number, b: number, t: number) => a + (b - a) * t;
	const corner = (i: number, j: number, k: number) =>
		hash(ix + i, iy + j, iz + k, salt);
	return mix(
		mix(
			mix(corner(0, 0, 0), corner(1, 0, 0), fx),
			mix(corner(0, 1, 0), corner(1, 1, 0), fx),
			fy,
		),
		mix(
			mix(corner(0, 0, 1), corner(1, 0, 1), fx),
			mix(corner(0, 1, 1), corner(1, 1, 1), fx),
			fy,
		),
		fz,
	);
}

/**
 * How much body hair covers a point: the chest between the collarbones and the belly, and the forearms.
 * Noise stretched along the lie of the hair (down the chest, along the arm) reads as short strands.
 */
function bodyHair(
	x: number,
	y: number,
	z: number,
	head: HeadFrame,
	density: number,
) {
	const neck = head.bottom;
	const ax = Math.abs(x);
	const patch = 0.75 + 0.5 * noise(x / 0.03, y / 0.03, z / 0.03, 31);
	const chest =
		ramp(neck - 0.38, neck - 0.28, y) *
		(1 - ramp(neck - 0.14, neck - 0.06, y)) *
		(1 - ramp(0.07 * patch, 0.15 * patch, ax)) *
		ramp(0, 0.04, z);
	const arm = ramp(0.34, 0.44, ax) * (1 - ramp(0.58, 0.64, ax));
	const zone = Math.min(1, Math.max(chest, arm) * patch);
	if (zone <= 0) return 0;
	const streak =
		chest > arm
			? noise(x / 0.0011, y / 0.006, z / 0.0011, 32)
			: noise(x / 0.006, y / 0.0011, z / 0.0011, 33);
	const threshold = [1, 0.76, 0.68, 0.6][density] ?? 0.68;
	return ramp(threshold, threshold + 0.1, streak) * zone;
}

/**
 * Paints the layers into a skin texture (RGBA rows, `texels` of them, `map` its surface map) and keeps
 * the rest as drawn. `hair` is the body hair's `#rrggbb` colour as it should show; `gain` the skin tone's
 * multiplier of the texture, undone on the hair so that it keeps its colour on any skin.
 */
export function paintSkin(
	source: ArrayLike<number>,
	texels: number,
	map: Float32Array,
	head: HeadFrame,
	layers: SkinLayers,
	hair: readonly number[],
	gain: readonly number[],
) {
	const out = Uint8Array.from(source);
	const { freckles, scar: cut, bodyHair: hairs } = layers;
	for (let p = 0; p < texels; p++) {
		const x = map[3 * p] ?? Number.NaN;
		if (Number.isNaN(x)) continue;
		const y = map[3 * p + 1] ?? 0;
		const z = map[3 * p + 2] ?? 0;
		const i = 4 * p;
		let r = out[i] ?? 0;
		let g = out[i + 1] ?? 0;
		let b = out[i + 2] ?? 0;
		if (freckles) {
			const f = 0.75 * freckle(x, y, z, head, freckles);
			r *= 1 - 0.25 * f;
			g *= 1 - 0.4 * f;
			b *= 1 - 0.5 * f;
		}
		if (cut) {
			const { line, edge } = scar(cut, x, y, z, head);
			const pale = (r + g + b) / 3;
			r =
				r * (1 - 0.15 * edge) * (1 - line) + Math.min(255, pale * 1.28) * line;
			g =
				g * (1 - 0.22 * edge) * (1 - line) + Math.min(255, pale * 1.02) * line;
			b =
				b * (1 - 0.22 * edge) * (1 - line) + Math.min(255, pale * 0.95) * line;
		}
		if (hairs) {
			const h = 0.8 * bodyHair(x, y, z, head, hairs);
			r = r * (1 - h) + ((hair[0] ?? 0) / (gain[0] || 1)) * h;
			g = g * (1 - h) + ((hair[1] ?? 0) / (gain[1] || 1)) * h;
			b = b * (1 - h) + ((hair[2] ?? 0) / (gain[2] || 1)) * h;
		}
		out[i] = Math.min(255, Math.round(r));
		out[i + 1] = Math.min(255, Math.round(g));
		out[i + 2] = Math.min(255, Math.round(b));
	}
	return out;
}
