import type { Engine } from "@babylonjs/core/Engines/engine.js";
import type { Material } from "@babylonjs/core/Materials/material.js";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase.js";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer.js";
import { RegisterClass } from "@babylonjs/core/Misc/typeStore.js";
import { gustLength, gustSpeed, type Wind } from "./world-wind";

/** What every swaying material reads each frame: the shared wind and the game clock in minutes. */
const shared = { direction: 0, strength: 0, minutes: 0 };

/** Sets the wind all flora bends to; called once a frame. `minutes` stands still under reduced motion. */
export function setFloraWind(wind: Wind, minutes: number) {
	shared.direction = wind.direction;
	shared.strength = wind.strength;
	shared.minutes = minutes;
}

/**
 * Bends a plant with the wind in the vertex shader: the higher a vertex stands above the plant's foot,
 * the further it leans, with a sway whose phase comes from where the plant stands, so no two sway as one.
 * With `gusts`, a band of lighter tint crosses the ground cover along the wind, as `gustAt` describes.
 */
class FloraSway extends MaterialPluginBase {
	constructor(
		material: Material,
		/** Settable: a cloned material parses its plugin back with the default, and the caller sets it again. */
		public gusts = false,
	) {
		super(material, "FloraSway", 200, { FLORASWAY: false, FLORAGUST: false });
		this._enable(true);
	}
	override prepareDefines(defines: Record<string, unknown>) {
		defines.FLORASWAY = true;
		defines.FLORAGUST = this.gusts;
	}
	override getClassName() {
		return "FloraSway";
	}
	override getUniforms() {
		return {
			ubo: [
				{ name: "floraWind", size: 4, type: "vec4" },
				{ name: "floraGust", size: 2, type: "vec2" },
			],
			vertex: "uniform vec4 floraWind;\nuniform vec2 floraGust;",
		};
	}
	override bindForSubMesh(
		uniformBuffer: UniformBuffer,
		_scene: unknown,
		_engine: Engine,
	) {
		uniformBuffer.updateFloat4(
			"floraWind",
			Math.cos(shared.direction),
			Math.sin(shared.direction),
			shared.strength,
			shared.minutes,
		);
		uniformBuffer.updateFloat2("floraGust", gustSpeed, gustLength);
	}
	override getCustomCode(shaderType: string): Record<string, string> {
		if (shaderType === "vertex")
			return {
				CUSTOM_VERTEX_DEFINITIONS: "varying float vFloraGust;",
				CUSTOM_VERTEX_UPDATE_WORLDPOS: `
#ifdef FLORASWAY
{
	vec3 foot = finalWorld[3].xyz;
	float rise = clamp(worldPos.y - foot.y, 0.0, 2.0);
	float phase = dot(foot.xz, vec2(0.37, 0.61));
	float along = dot(worldPos.xz, floraWind.xy);
	float wave = sin((along - floraWind.w * floraGust.x) / floraGust.y * 6.2831853);
	float gust = pow(max(0.0, wave), 4.0) * floraWind.z;
	float sway = sin(floraWind.w * 2.5 + phase) * 0.35 + 0.65;
	float lean = rise * (0.1 + 0.45 * floraWind.z * sway + 0.6 * gust);
	worldPos.xz += floraWind.xy * lean;
	vFloraGust = gust;
}
#endif
`,
			};
		return {
			CUSTOM_FRAGMENT_DEFINITIONS: "varying float vFloraGust;",
			CUSTOM_FRAGMENT_UPDATE_ALBEDO: `
#ifdef FLORAGUST
surfaceAlbedo *= 1.0 + 0.35 * vFloraGust;
#endif
`,
		};
	}
}

/** The plants that bend: grasses, flowers, nettles, ferns and shrubs; rocks, stumps and trees stand still. */
export const sways = (id: string) =>
	/^(grass|dandelion|celandine|nettle|weed|fern|shrub)/.test(id);

// A material clone rebuilds its plugins by class name: without this the clone throws "FloraSway not found".
RegisterClass("BABYLON.FloraSway", FloraSway);

/**
 * Makes a plant's materials bend with the wind; ground cover also shows the gusts crossing it. Only PBR
 * materials (what the plant files load as) take it, as the tint works on their albedo.
 */
export function swayWithWind(materials: readonly Material[], gusts: boolean) {
	for (const material of materials) {
		if (material.getClassName() !== "PBRMaterial") continue;
		const plugin = material.pluginManager?.getPlugin("FloraSway");
		if (plugin) (plugin as FloraSway).gusts = gusts;
		else new FloraSway(material, gusts);
	}
}
