import { seeded } from "./terrain";

export const worldSize = 2_000;

export function heightAt(x: number, z: number, seed: number): number {
	const phase = seeded(0, 0, seed) * 8;
	return (
		9 * Math.sin(x / 133 + phase) * Math.cos(z / 170) +
		5 * Math.sin((x + z) / 86) +
		1.4 * Math.cos((x - z) / 22)
	);
}
