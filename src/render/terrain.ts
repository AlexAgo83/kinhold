export function seeded(x: number, z: number, seed: number): number {
	let n = Math.imul(x ^ seed, 0x45d9f3b) ^ Math.imul(z, 0x119de1f3);
	n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
	return ((n ^ (n >>> 16)) >>> 0) / 2 ** 32;
}
