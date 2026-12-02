// Renderer resource names, URL protocol and GLSL. None is UI copy.
export const resources = {
	bench: "bench",
	enabled: "1",
	visibilityChange: "visibilitychange",
	camera: "camera",
	contain: "contain",
	quality: "quality",
	pause: "benchPause",
	asset: "/render-assets/humanoid.glb",
	walk: "Walk_Loop",
	binaryGltf: ".glb",
	low: "low",
	default: "default",
	high: "high",
	software: "software",
	hardware: "hardware",
	unknown: "unknown",
	maskedRenderer: /^(?:webkit webgl|mozilla|unknown renderer)$/i,
	loading: "loading",
	running: "running",
	complete: "complete",
	refused: "refused",
	paused: "paused",
	empty: "empty",
	contextLost: "context-lost",
	setupFailed: "setup-failed",
	insufficientFrames: "insufficient-frames",
	foreground: "visible",
	matrix: "matrix",
	bakedSettings: "bakedVertexAnimationSettingsInstanced",
	soil: "meadow",
	grass: "grass",
	ground: "terrain",
	crowd: "humanoid",
	sky: "sky",
	sun: "sun",
	ambient: "ambient",
	skyTint: "#9CC8E0",
	meadowTint: "#8DB255",
	ochreTint: "#D9A55B",
	softwareRenderer:
		/swiftshader|llvmpipe|softpipe|software|basic render driver/i,
} as const;

export const skyShader = {
	vertexSource: `
		precision highp float;
		attribute vec3 position;
		uniform mat4 worldViewProjection;
		varying float height;
		void main() {
			height = normalize(position).y;
			gl_Position = worldViewProjection * vec4(position, 1.0);
		}
	`,
	fragmentSource: `
		precision mediump float;
		varying float height;
		void main() {
			vec3 horizon = vec3(0.612, 0.784, 0.878);
			vec3 zenith = vec3(0.28, 0.55, 0.75);
			gl_FragColor = vec4(mix(horizon, zenith, smoothstep(0.0, 0.85, height)), 1.0);
		}
	`,
};
export const skyAttributes = ["position"];
export const skyUniforms = ["worldViewProjection"];
