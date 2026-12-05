import type { Material } from "@babylonjs/core/Materials/material.js";
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase.js";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer.js";

export type FloraEye = { x: number; z: number; altitude: number };

export class RegionFloraFade extends MaterialPluginBase {
	constructor(
		material: Material,
		private readonly eye: FloraEye,
		private readonly reach: number,
		private readonly seedSize: number,
		private readonly tree: "near" | "far" | undefined,
	) {
		super(material, "RegionFloraFade", 200, undefined, false);
		this._pluginManager._addPlugin(this);
		this._enable(true);
	}

	getUniforms() {
		return {
			ubo: [{ name: "regionFloraEye", size: 3, type: "vec3" }],
			vertex: "uniform vec3 regionFloraEye;",
		};
	}

	bindForSubMesh(buffer: UniformBuffer) {
		const { x, z, altitude } = this.eye;
		buffer.updateFloat3("regionFloraEye", x, z, altitude);
	}

	getCustomCode(shaderType: string): Record<string, string> {
		const varying = "varying float regionFloraCoverage;";
		if (shaderType === "vertex") {
			return {
				CUSTOM_VERTEX_DEFINITIONS: varying,
				CUSTOM_VERTEX_UPDATE_WORLDPOS: `
					vec2 plant = finalWorld[3].xz;
					vec2 cell = floor(plant / ${this.seedSize.toFixed(1)}) * ${this.seedSize.toFixed(1)};
					vec2 delta = regionFloraEye.xy - clamp(regionFloraEye.xy, cell, cell + ${this.seedSize.toFixed(1)});
					float gap = length(vec3(delta, regionFloraEye.z));
					regionFloraCoverage = 1.0 - smoothstep(${(this.reach - 6).toFixed(1)}, ${(this.reach + 6).toFixed(1)}, gap);
					${this.tree === "far" ? "regionFloraCoverage *= smoothstep(94.0, 106.0, gap);" : ""}
				`,
			};
		}
		return {
			CUSTOM_FRAGMENT_DEFINITIONS: varying,
			CUSTOM_FRAGMENT_MAIN_BEGIN: `
				float threshold = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
				${this.tree === "far" ? "threshold = 1.0 - threshold;" : ""}
				if (regionFloraCoverage <= threshold) discard;
			`,
		};
	}
}
