import { surfaceMap } from "./skin-paint";

// A 64-texel texture covered by one square of chest seen from the front: 0.4 m wide, 0.4 m tall.
export const size = 64;
export const head = { bottom: 1.55, top: 1.75, front: 0.11 };
const chest = {
	positions: [-0.2, 1.5, 0.05, 0.2, 1.5, 0.05, 0.2, 1.1, 0.05, -0.2, 1.1, 0.05],
	uvs: [0, 0, 1, 0, 1, 1, 0, 1],
	indices: [0, 1, 2, 0, 2, 3],
};
export const map = surfaceMap([chest], size, size);
export const skin = new Uint8Array(size * size * 4).fill(160);
