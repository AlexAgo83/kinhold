import { ColorCurves } from "@babylonjs/core/Materials/colorCurves.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import type { BiomeLook, Grade, Rgb } from "../sim/world/biome-look";

const white = (): Color3 => new Color3(1, 1, 1);
const between = (noon: Rgb, dusk: Rgb, share: number) =>
	new Color3(
		noon[0] + (dusk[0] - noon[0]) * share,
		noon[1] + (dusk[1] - noon[1]) * share,
		noon[2] + (dusk[2] - noon[2]) * share,
	);

/**
 * The biome's light at an hour (see the simulation's biome look): the sun and sky fill multipliers, the fog
 * colour and how far the engine's own fog moves toward it, and the colour grading, each between noon and
 * dusk by the engine's dusk term. Without a look (a baked region alone) every part is neutral.
 */
export function biomeLight(look: BiomeLook | undefined, dusk: number) {
	if (!look)
		return {
			sun: white(),
			ambient: white(),
			fog: white(),
			fogShare: 0,
			grade: undefined,
		};
	const at = <T>(pair: { noon: T; dusk: T }, pick: (value: T) => number) =>
		pick(pair.noon) + (pick(pair.dusk) - pick(pair.noon)) * dusk;
	// The hue turns the short way round between noon and dusk.
	const turn =
		((((look.grade.dusk.hue - look.grade.noon.hue) % 360) + 540) % 360) - 180;
	const grade: Grade = {
		hue: (look.grade.noon.hue + turn * dusk + 360) % 360,
		density: at(look.grade, (g) => g.density),
		saturation: at(look.grade, (g) => g.saturation),
		exposure: at(look.grade, (g) => g.exposure),
	};
	return {
		sun: between(look.sun.noon, look.sun.dusk, dusk),
		ambient: between(look.ambient.noon, look.ambient.dusk, dusk),
		fog: between(look.fog.noon, look.fog.dusk, dusk),
		fogShare: look.share,
		grade,
	};
}

/** Sets the colour grading's curves to a biome grading; none, or one with no strength, turns them off. */
export function gradeCurves(
	settings: {
		colorCurvesEnabled: boolean;
		colorCurves: ColorCurves | null;
	},
	grade: Grade | undefined,
) {
	const active =
		grade !== undefined &&
		(grade.density !== 0 || grade.saturation !== 0 || grade.exposure !== 0);
	settings.colorCurvesEnabled = active;
	if (!active) return;
	settings.colorCurves ??= new ColorCurves();
	const curves = settings.colorCurves;
	curves.globalHue = grade.hue;
	curves.globalDensity = grade.density;
	curves.globalSaturation = grade.saturation;
	curves.globalExposure = grade.exposure;
}

/**
 * A biome colour multiplier read on a small grid over a square and blended in between: the ground asks it
 * once a vertex, and the look itself is read only (cells + 1)² times.
 */
export function sampledTint(
	read: (x: number, z: number) => Rgb,
	x0: number,
	z0: number,
	size: number,
	cells = 2,
) {
	const step = size / cells;
	const grid: Rgb[] = [];
	for (let row = 0; row <= cells; row++)
		for (let col = 0; col <= cells; col++)
			grid.push(read(x0 + col * step, z0 + row * step));
	const out: [number, number, number] = [1, 1, 1];
	return (x: number, z: number): Rgb => {
		const u = Math.min(cells, Math.max(0, (x - x0) / step));
		const v = Math.min(cells, Math.max(0, (z - z0) / step));
		const col = Math.min(cells - 1, Math.floor(u));
		const row = Math.min(cells - 1, Math.floor(v));
		const fu = u - col;
		const fv = v - row;
		const at = (c: number, r: number) => grid[r * (cells + 1) + c] as Rgb;
		const [a, b, c, d] = [
			at(col, row),
			at(col + 1, row),
			at(col, row + 1),
			at(col + 1, row + 1),
		];
		for (let k = 0; k < 3; k++)
			out[k] =
				((a[k] as number) * (1 - fu) + (b[k] as number) * fu) * (1 - fv) +
				((c[k] as number) * (1 - fu) + (d[k] as number) * fu) * fv;
		return out;
	};
}
