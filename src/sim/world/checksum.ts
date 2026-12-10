/** The typed arrays a generated tile is made of. */
export type ChecksumSource = Uint8Array | Uint16Array | Uint32Array;

/**
 * FNV-1a over the elements of a typed array, 32 bits. Wider elements are fed least significant byte
 * first, so the result does not depend on the byte order of the machine. A golden checksum pinned in
 * a test then catches any change of the generator, on any engine.
 */
export function checksum(data: ChecksumSource): number {
	const bytes = data.BYTES_PER_ELEMENT;
	let state = 0x811c9dc5;
	for (let index = 0; index < data.length; index++) {
		const value = data[index] as number;
		for (let byte = 0; byte < bytes; byte++) {
			state ^= (value >>> (byte * 8)) & 0xff;
			state = Math.imul(state, 0x01000193);
		}
	}
	return state >>> 0;
}
