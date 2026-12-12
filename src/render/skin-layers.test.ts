import { VertexBuffer } from "@babylonjs/core/Buffers/buffer.js";
import { expect, test } from "vitest";
import { uvKindFor } from "./skin-layers";

test("a skin texture is painted over the UV set it is drawn with", () => {
	expect(uvKindFor(0)).toBe(VertexBuffer.UVKind);
	// The face texture sits on the third set: reading the first one smeared the whole face.
	expect(uvKindFor(2)).toBe(VertexBuffer.UV3Kind);
	expect(uvKindFor(9)).toBe(VertexBuffer.UVKind);
});
