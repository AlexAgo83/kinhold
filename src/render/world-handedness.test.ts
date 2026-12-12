import { expect, test } from "vitest";
import { worldHandedness } from "./world-handedness";

test("the world stays mirrored unless a test or capture asks for the standard handedness", () => {
	expect(worldHandedness("")).toBe("mirrored");
	expect(worldHandedness("?handedness=mirrored")).toBe("mirrored");
	expect(worldHandedness("?handedness=other")).toBe("mirrored");
	expect(worldHandedness("?seed=7&handedness=standard")).toBe("standard");
});
