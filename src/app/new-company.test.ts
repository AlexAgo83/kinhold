import { afterEach, expect, test, vi } from "vitest";
import { loadSettings, saveSettings } from "../ui/settings";
import { newCompany } from "./new-company";

const character = (name: string) => ({
	name,
	body: "man",
	proportions: { build: 0, height: 1, legs: 1, arms: 1, shoulders: 1, head: 1 },
	worn: [],
});
const group = [character("Avel"), character("Edda"), character("Aldric")];

function stubStorage(entries: Record<string, string> = {}) {
	const store = new Map(Object.entries(entries));
	vi.stubGlobal("localStorage", {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => store.set(key, value),
	});
	vi.stubGlobal("window", {});
}

afterEach(() => vi.unstubAllGlobals());

test("a new game starts with the player alone unless the setting is on", () => {
	stubStorage({
		"kinfall.company": JSON.stringify({ seed: 7, members: group }),
	});
	expect(newCompany()).toHaveLength(1);
	expect(newCompany(false)).toHaveLength(1);
	expect(newCompany(true)).toHaveLength(3);
	expect(newCompany(true)[0]?.character?.name).toBe("Avel");
});

test("the player alone is the first member of the saved group", () => {
	stubStorage({
		"kinfall.company": JSON.stringify({ seed: 7, members: group }),
	});
	expect(newCompany(false)[0]?.character?.name).toBe("Avel");
});

test("the start-with-3 setting is off by default and persists", () => {
	stubStorage();
	expect(loadSettings("en").startWithThree).toBe(false);
	const settings = loadSettings("en");
	settings.startWithThree = true;
	saveSettings(settings);
	expect(loadSettings("en").startWithThree).toBe(true);
});
