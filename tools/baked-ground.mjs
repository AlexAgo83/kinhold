// Reads the ground blend maps of Thistlewake's baked tiles (8-bit, non-interlaced RGB or RGBA PNG).
// Shared by the tools that look at the baked border: tools/bake-border.mjs and
// tools/bench-world-border.mjs.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";

/** Decodes an 8-bit, non-interlaced RGB or RGBA PNG into `{ width, channels, data }`. */
function decodePng(bytes) {
	let at = 8;
	let width = 0;
	let channels = 0;
	const parts = [];
	while (at < bytes.length) {
		const length = bytes.readUInt32BE(at);
		const type = bytes.toString("latin1", at + 4, at + 8);
		const body = bytes.subarray(at + 8, at + 8 + length);
		if (type === "IHDR") {
			width = body.readUInt32BE(0);
			channels = body[9] === 6 ? 4 : body[9] === 2 ? 3 : 0;
			if (body[8] !== 8 || channels === 0 || body[12] !== 0)
				throw new Error("Unsupported PNG");
		} else if (type === "IDAT") parts.push(body);
		at += length + 12;
	}
	const raw = inflateSync(Buffer.concat(parts));
	const stride = width * channels;
	const rows = raw.length / (stride + 1);
	const out = Buffer.alloc(rows * stride);
	for (let row = 0; row < rows; row++) {
		const filter = raw[row * (stride + 1)];
		for (let i = 0; i < stride; i++) {
			const value = raw[row * (stride + 1) + 1 + i];
			const left = i >= channels ? out[row * stride + i - channels] : 0;
			const up = row > 0 ? out[(row - 1) * stride + i] : 0;
			const upLeft =
				row > 0 && i >= channels ? out[(row - 1) * stride + i - channels] : 0;
			let predicted = 0;
			if (filter === 1) predicted = left;
			else if (filter === 2) predicted = up;
			else if (filter === 3) predicted = (left + up) >> 1;
			else if (filter === 4) {
				const p = left + up - upLeft;
				const pa = Math.abs(p - left);
				const pb = Math.abs(p - up);
				const pc = Math.abs(p - upLeft);
				predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
			}
			out[row * stride + i] = (value + predicted) & 255;
		}
	}
	return { width, channels, data: out };
}

/** Reads the ground blend map of the baked tile (`x`, `z`) in `directory`. */
export function readBakedMix(directory, x, z) {
	return decodePng(readFileSync(join(directory, `tile-${x}-${z}-mix.png`)));
}
