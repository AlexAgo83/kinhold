/**
 * With KINFALL_GPU=1 the browser runs must draw on the graphics card. `gpuEnvironment` points Mesa at the
 * card on a WSL worker (its default is llvmpipe, on the CPU); the global setup opens one page with the
 * suite's launch options and stops the run at once, with the renderer named, when WebGL is software.
 */
import { existsSync } from "node:fs";
import { chromium, type FullConfig } from "@playwright/test";

/** Software WebGL renderers: Mesa's llvmpipe and Chromium's SwiftShader. */
export const softwareRenderer = /llvmpipe|swiftshader|softpipe/i;

/** On WSL, Mesa reaches the card through its D3D12 driver, and must be told to take the NVIDIA one. */
export function gpuEnvironment() {
	if (!existsSync("/usr/lib/wsl/lib")) return;
	process.env.GALLIUM_DRIVER ||= "d3d12";
	process.env.MESA_D3D12_DEFAULT_ADAPTER_NAME ||= "NVIDIA";
}

export default async function gpuGuard(config: FullConfig) {
	const browser = await chromium.launch(
		config.projects[0]?.use.launchOptions ?? {},
	);
	try {
		const page = await browser.newPage();
		const renderer = await page.evaluate(() => {
			const gl = document.createElement("canvas").getContext("webgl2");
			const info = gl?.getExtension("WEBGL_debug_renderer_info");
			return info && gl
				? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
				: "no WebGL";
		});
		console.log(`KINFALL_GPU renderer: ${renderer}`);
		if (softwareRenderer.test(renderer) || renderer === "no WebGL")
			throw new Error(
				`KINFALL_GPU=1 but WebGL draws on the CPU (${renderer}): check that the card is visible (nvidia-smi) and, on WSL, GALLIUM_DRIVER=d3d12 with MESA_D3D12_DEFAULT_ADAPTER_NAME=NVIDIA.`,
			);
	} finally {
		await browser.close();
	}
}
