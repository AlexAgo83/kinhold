import { afterEach, expect, test, vi } from "vitest";
import { loadSettings, saveSettings } from "./settings";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
	getItem: (key: string) => store.get(key) ?? null,
	setItem: (key: string, value: string) => void store.set(key, value),
});
vi.stubGlobal("navigator", { languages: ["en"] });
afterEach(() => store.clear());

test("the developer map without fog is off by default and round trips", () => {
	const settings = loadSettings("en");
	expect(settings.revealMap).toBe(false);
	settings.revealMap = true;
	saveSettings(settings);
	expect(loadSettings("en").revealMap).toBe(true);
});
