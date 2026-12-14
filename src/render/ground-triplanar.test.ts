import { Effect } from "@babylonjs/core/Materials/effect.js";
import { expect, it } from "vitest";
import "@babylonjs/materials/terrain/terrain.fragment.js";
import { snowSource, triplanarSource } from "./ground-triplanar";

const terrain = () => Effect.ShadersStore.terrainPixelShader as string;

it("reads the three photographs through the steep-face read, at their repeats per metre", () => {
	const patched = triplanarSource(terrain(), [0.25, 0.25, 0.5]);
	expect(patched).toBeDefined();
	expect(patched).toContain(
		"vec4 diffuse3Color=groundRead(diffuse3Sampler,vTextureUV*diffuse3Infos,0.5);",
	);
	expect(patched).not.toContain("texture2D(diffuse1Sampler,vTextureUV");
	// Steep faces take their blend from the height, before the photographs are mixed by it.
	const source0 = patched as string;
	expect(source0.indexOf("baseColor.rgb=mix(mix(vec3(0.,1.")).toBeGreaterThan(
		-1,
	);
	expect(source0.indexOf("baseColor.rgb=mix(mix(vec3(0.,1.")).toBeLessThan(
		source0.indexOf("vec4 diffuse1Color=groundRead("),
	);
	// The helper is declared once, before main, where the varyings it reads are in scope.
	const source = patched as string;
	expect(source.split("vec4 groundRead(").length).toBe(2);
	expect(source.indexOf("vec4 groundRead(")).toBeLessThan(
		source.indexOf("void main(void)"),
	);
	expect(source.indexOf("varying vec3 vPositionW")).toBeLessThan(
		source.indexOf("vec4 groundRead("),
	);
});

it("writes whole repeats as GLSL floats", () => {
	expect(triplanarSource(terrain(), [1, 2, 3])).toContain(
		"vTextureUV*diffuse2Infos,2.);",
	);
});

it("leaves a shader it does not know alone", () => {
	expect(triplanarSource("void main(void){}", [1, 1, 1])).toBeUndefined();
	const once = triplanarSource(terrain(), [1, 1, 1]) as string;
	expect(triplanarSource(once, [1, 1, 1])).toBeUndefined();
});

it("adds the snow layer after the three photographs' blend, from the blend map's alpha (M-2248)", () => {
	const source = Effect.ShadersStore.terrainPixelShader as string;
	const snowy = snowSource(source);
	expect(snowy).toBeDefined();
	expect(snowy).toContain("float snowCover=1.-baseColor.a;");
	const blend = snowy?.indexOf("baseColor.rgb=mix(diffuse2Color.rgb") ?? -1;
	expect(snowy?.indexOf("snowCover") ?? -1).toBeGreaterThan(blend);
	expect(snowSource("void main(void){}")).toBeUndefined();
});
