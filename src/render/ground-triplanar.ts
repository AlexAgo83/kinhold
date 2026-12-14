import { Effect } from "@babylonjs/core/Materials/effect.js";
// TerrainMaterial loads its shaders only when the first ground compiles, too late to patch them: load the
// fragment shader now, so the patch below finds it (it registers itself once).
import "@babylonjs/materials/terrain/terrain.fragment.js";
import { courseThickness } from "./rock-strata";

/**
 * The ground textures on steep faces (M-2229). The terrain material maps its three photographs from above,
 * so a cliff a hundred metres tall reads a few texels spread down its whole face: long vertical streaks. On a
 * steep face the photographs are also read from the side, along the axis the surface faces (triplanar), and
 * the three reads are blended by how much the surface faces each axis. Ground flatter than `flatFacing`
 * keeps its single read from above, so open country pays nothing.
 */

/** The up component of the normal above which the ground is read from above only (about 23 degrees). */
const flatFacing = 0.92;
/** The blend map's pebble weight over which a steep face is scree, not a cliff: it keeps its pebbles (M-2290). */
const screeFrom = 0.85;
const screeTo = 0.98;
/** The up component of the normal under which a face takes its blend from the height alone (about 53 degrees). */
const cliffFacing = 0.6;

function round(value: number) {
	return Math.round(value * 10000) / 10000;
}

/** The three photographs' reads in the terrain shader, as Babylon writes them. */
const planarReads =
	"vec4 diffuse1Color=texture2D(diffuse1Sampler,vTextureUV*diffuse1Infos);vec4 diffuse2Color=texture2D(diffuse2Sampler,vTextureUV*diffuse2Infos);vec4 diffuse3Color=texture2D(diffuse3Sampler,vTextureUV*diffuse3Infos);";
const mainStart = "void main(void)";

/** A literal for GLSL: always with a decimal point. */
function float(value: number) {
	const text = String(value);
	return text.includes(".") || text.includes("e") ? text : `${text}.`;
}

/**
 * The terrain shader with its photographs read from the side on steep faces, or undefined when the shader is
 * not the one this was written against. `perMetre` gives each photograph's repeats per metre: the side reads
 * use world metres, the read from above keeps the material's own coordinates.
 */
export function triplanarSource(
	source: string,
	perMetre: readonly [number, number, number],
) {
	if (source.split(planarReads).length !== 2) return undefined;
	if (source.split(mainStart).length !== 2) return undefined;
	if (!source.includes("varying vec3 vPositionW")) return undefined;
	// The blend map is read from above as well, at a few metres a texel: on a face a hundred metres tall each
	// of its texels runs far down the slope. Steep faces take their blend from the height instead, as courses
	// of earth and stone (rock-strata.ts), sharp at any height of the face.
	// Scree (a pebble weight near its full, M-2290) keeps its stone: the courses turned it to the dark earth photograph.
	const strata = `#ifdef NORMAL
float levelGround=smoothstep(${float(cliffFacing)},${float(flatFacing)},abs(normalize(vNormalW)).y);
if(levelGround<1.){float lift=vPositionW.y+0.55*sin(vPositionW.x*0.011+vPositionW.z*0.007);
float course=0.5+0.5*(0.7*sin(lift*${float(round((2 * Math.PI) / courseThickness))})+0.3*sin(lift*${float(round((2 * Math.PI) / 0.9))}));
baseColor.rgb=mix(mix(vec3(0.,1.,0.35+0.65*course),vec3(0.,0.04,1.),smoothstep(${float(screeFrom)},${float(screeTo)},baseColor.b)),baseColor.rgb,levelGround);}
#endif
`;
	const reads = perMetre
		.map(
			(scale, at) =>
				`vec4 diffuse${at + 1}Color=groundRead(diffuse${at + 1}Sampler,vTextureUV*diffuse${at + 1}Infos,${float(scale)});`,
		)
		.join("");
	const helper = `vec4 groundRead(sampler2D map,vec2 above,float perMetre){
#ifdef NORMAL
vec3 facing=abs(normalize(vNormalW));
if(facing.y>${float(flatFacing)})return texture2D(map,above);
vec3 weight=facing*facing;weight*=weight;weight/=weight.x+weight.y+weight.z;
vec4 fromX=texture2D(map,vec2(vPositionW.z,vPositionW.y)*perMetre);
vec4 fromZ=texture2D(map,vec2(vPositionW.x,vPositionW.y)*perMetre);
return fromX*weight.x+texture2D(map,above)*weight.y+fromZ*weight.z;
#else
return texture2D(map,above);
#endif
}
`;
	return source
		.replace(planarReads, strata + reads)
		.replace(mainStart, `${helper}${mainStart}`);
}

/** The last step of the three photographs' blend in the terrain shader, as Babylon writes it. */
const layerBlend =
	"baseColor.rgb=mix(diffuse2Color.rgb,diffuse3Color.rgb,baseColor.b);";
/** Snow's colour at mid grain, and how far the pebble photograph's grain moves it. */
const snowWhite = [0.74, 0.77, 0.84] as const;
const snowGrain = 0.25;

/**
 * The terrain shader with Lanternfell's snow (sub-biome.ts, M-2248) as a fourth layer over the three photographs:
 * the blend map's alpha, 255 for none and 0 for full (region-tiles.ts, `blendMap`), whitens the ground. The pebble
 * photograph's grain shows through it, and a face steeper than about 45 degrees holds less of it. Undefined when the
 * shader is not the one this was written against.
 */
export function snowSource(source: string) {
	if (source.split(layerBlend).length !== 2) return undefined;
	const white = snowWhite.map(float).join(",");
	const snow = `float snowCover=1.-baseColor.a;
if(snowCover>0.){float grain=dot(diffuse3Color.rgb,vec3(0.3,0.59,0.11));
#ifdef NORMAL
snowCover*=smoothstep(0.55,0.8,abs(normalize(vNormalW)).y);
#endif
baseColor.rgb=mix(baseColor.rgb,vec3(${white})*(${float(1 - snowGrain / 2)}+${float(snowGrain)}*grain),snowCover);}
`;
	return source.replace(layerBlend, layerBlend + snow);
}

let patched = false;

/** Reads the ground's photographs from the side on steep faces and adds the snow layer, once per page; before any ground is built. */
export function useTriplanarGround(
	perMetre: readonly [number, number, number],
) {
	if (patched) return;
	const source = Effect.ShadersStore.terrainPixelShader;
	const next = source && triplanarSource(source, perMetre);
	if (next) Effect.ShadersStore.terrainPixelShader = next;
	const snowy = snowSource(Effect.ShadersStore.terrainPixelShader ?? "");
	if (snowy) Effect.ShadersStore.terrainPixelShader = snowy;
	patched = true;
}
