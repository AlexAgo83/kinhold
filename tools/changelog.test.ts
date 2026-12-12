import { expect, test } from "vitest";
import { cleanTitle, newsTag } from "./changelog.mjs";

test("cleans squash and mission titles and discards maintenance subjects", () => {
	expect(cleanTitle(" [M-1234] Add river crossings (#399) ")).toBe(
		"Add river crossings",
	);
	expect(cleanTitle("[M-1234] Add wall maps")).toBe("Add wall maps");
	expect(cleanTitle("Double walking speed (#400)")).toBe(
		"Double walking speed",
	);
	for (const title of [
		"Refresh the catalog",
		"Log the run",
		"List the tool",
		"Fix CI",
		"Repair a broken script",
		"Bump an asset",
		"docs: update the notes",
		"Code map refresh",
		"Captures: update framing",
		"Tests: add coverage",
		"Apply mission",
		"Record Jarvis Logics batch",
	]) {
		expect(cleanTitle(`[M-1234] ${title} (#399)`)).toBe("");
	}
});

test("chooses tags by keyword with world, society and interface precedence", () => {
	for (const title of ["World map", "Open water", "Rivers", "BIOME", "Terrain"])
		expect(newsTag(title)).toBe("menuNewsWorld");
	for (const title of ["Camp menu", "Residents", "Hunting", "Society"])
		expect(newsTag(title)).toBe("menuNewsSociety");
	for (const title of ["Menu", "Settings", "Map", "Studio", "UI"])
		expect(newsTag(title)).toBe("menuNewsInterface");
	for (const title of [
		"Double walking speed",
		"Reward a camper",
		"Fix a build",
	])
		expect(newsTag(title)).toBe("menuNewsGame");
});
