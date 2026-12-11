import { afterEach, expect, test, vi } from "vitest";
import { captureThemes } from "./capture-themes.mjs";

afterEach(() => vi.unstubAllEnvs());

test("captures light when KH_THEMES is unset", () => {
	vi.stubEnv("KH_THEMES", undefined);
	expect(captureThemes()).toEqual(["light"]);
});

test("captures the single theme selected in KH_THEMES", () => {
	vi.stubEnv("KH_THEMES", "dark");
	expect(captureThemes()).toEqual(["dark"]);
});

test("captures both themes in the requested order", () => {
	vi.stubEnv("KH_THEMES", "light, dark");
	expect(captureThemes()).toEqual(["light", "dark"]);
});

test("rejects an unknown capture theme with a clear error", () => {
	vi.stubEnv("KH_THEMES", "light,sepia");
	expect(() => captureThemes()).toThrow(
		'Invalid KH_THEMES entry "sepia". Expected light or dark.',
	);
});
