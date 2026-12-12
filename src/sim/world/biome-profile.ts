import type { BiomeId } from "./world-plan";

/**
 * How one biome shapes the fine ground of a generated tile (L2), on top of the coarse field.
 *
 * A profile adds metres to the height at a point; the tile generator multiplies that by the biome's
 * weight, so a biome border blends the two shapes and a point of another biome is untouched. Two
 * rules keep tiles seamless: a profile reads only world coordinates (never a tile origin), and it
 * uses only the exact operations of the determinism kit.
 */
export type BiomeProfile = {
	id: BiomeId;
	/**
	 * A smooth field from 0 to 1 that is cheap to evaluate. The generator samples it on the 32 m
	 * lattice and reads it back bilinearly, so it must vary slowly (a field, not a texture).
	 */
	mask(seed: number, x: number, y: number): number;
	/**
	 * Optional slow relief in metres, for shapes that vary over tens of metres or more (pools, dunes):
	 * like the mask it is sampled on the 32 m lattice and read back bilinearly, so its cost is paid
	 * once per lattice point and not once per sample. It receives the mask at the lattice point.
	 */
	relief?(seed: number, x: number, y: number, mask: number): number;
	/**
	 * The metres to add at a point, before weighting. `base` is the coarse height interpolated at the
	 * point, `mask` the interpolated value of the profile's own mask and `relief` the interpolated
	 * value of its slow relief (absent, read as 0, for a profile without one).
	 */
	offset(
		seed: number,
		x: number,
		y: number,
		base: number,
		mask: number,
		relief?: number,
		calm?: number,
	): number;
};

/** A cubic step from 0 at `from` to 1 at `to`: exact operations only. */
export function smoothstep(from: number, to: number, value: number): number {
	const t = value <= from ? 0 : value >= to ? 1 : (value - from) / (to - from);
	return t * t * (3 - 2 * t);
}
