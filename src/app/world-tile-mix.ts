/**
 * The generator stores the weights of three ground layers (meadow, trodden earth, pebbles) that sum
 * to 255. The renderer's ground map stores two fractions instead: green is the earth share of what
 * is not pebbles, blue is the pebble share, and the meadow is what remains. This rewrites the
 * generated weights in that convention, in place, so a generated tile feeds the same shader and the
 * same ground reading as a baked one.
 */
export function rendererMix(pixels: Uint8Array): Uint8Array {
	for (let at = 0; at < pixels.length; at += 4) {
		const meadow = pixels[at] ?? 0;
		const earth = pixels[at + 1] ?? 0;
		const open = meadow + earth;
		pixels[at + 1] = open > 0 ? Math.floor((earth * 255) / open + 0.5) : 0;
	}
	return pixels;
}
