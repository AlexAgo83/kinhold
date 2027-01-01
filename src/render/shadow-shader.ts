import { ShaderStore } from "@babylonjs/core/Engines/shaderStore.js";
import { shadowsFragmentFunctions } from "@babylonjs/core/Shaders/ShadersInclude/shadowsFragmentFunctions.js";

/**
 * Chromium 161 on a graphics card rejects Babylon's contact-hardening shadow functions ("sampler count is above the
 * per-stage limit"), which every material under a shadow carries: heads and cast shadows disappeared. The game
 * filters its shadows with PCF and never calls them, so they leave the shader before anything compiles.
 */
ShaderStore.IncludesShadersStore[shadowsFragmentFunctions.name] =
	shadowsFragmentFunctions.shader.replace(
		/#define inline\s+float computeShadowWithCSMPCSS\([\s\S]*(?=#endif\s+#endif\s*$)/,
		"",
	);
