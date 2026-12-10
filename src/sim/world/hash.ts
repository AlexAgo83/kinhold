/**
 * A stateless integer hash for the procedural world: the same (seed, layer, x, y) always gives the
 * same 32 bits, whatever was hashed before it. Only integer operations are used (Math.imul, shifts,
 * xor), so every engine produces the same bits. Coordinates are folded to 32-bit integers first.
 */
export function hash32(
	seed: number,
	layer: number,
	x: number,
	y: number,
): number {
	let state = mixWord(seed | 0, 0x9e3779b9);
	state = mixWord(layer | 0, state);
	state = mixWord(x | 0, state);
	state = mixWord(y | 0, state);
	return finalize(state);
}

/** The hash as a number in [0, 1): a power-of-two division, which is exact in IEEE 754. */
export function hashUnit(
	seed: number,
	layer: number,
	x: number,
	y: number,
): number {
	return hash32(seed, layer, x, y) / 4294967296;
}

/** Fold one 32-bit word into a running state (the body of a murmur3 style round). */
function mixWord(word: number, state: number): number {
	let mixed = Math.imul(word, 0xcc9e2d51);
	mixed = (mixed << 15) | (mixed >>> 17);
	mixed = Math.imul(mixed, 0x1b873593);
	let next = state ^ mixed;
	next = (next << 13) | (next >>> 19);
	return (Math.imul(next, 5) + 0xe6546b64) | 0;
}

/** The murmur3 finalizer: every input bit reaches every output bit. */
function finalize(state: number): number {
	let mixed = state ^ (state >>> 16);
	mixed = Math.imul(mixed, 0x85ebca6b);
	mixed ^= mixed >>> 13;
	mixed = Math.imul(mixed, 0xc2b2ae35);
	mixed ^= mixed >>> 16;
	return mixed >>> 0;
}
