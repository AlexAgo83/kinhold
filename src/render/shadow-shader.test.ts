import { ShaderStore } from "@babylonjs/core/Engines/shaderStore.js";
import { expect, test } from "vitest";
import "./shadow-shader";

test("materials carry the PCF shadow functions and not the contact-hardening ones Chromium 161 rejects", () => {
	const shader = ShaderStore.IncludesShadersStore.shadowsFragmentFunctions;
	expect(shader).not.toMatch(/PCSS|poissonSamplers/);
	expect(shader).toMatch(/computeShadowWithCSMPCF3\(/);
	expect(shader).toMatch(/computeShadowWithPCF3\(/);
	const count = (pattern: RegExp) => shader?.match(pattern)?.length;
	expect(count(/^#if/gm)).toBe(count(/^#endif/gm));
	expect(count(/\{/g)).toBe(count(/\}/g));
});
