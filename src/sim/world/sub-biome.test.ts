import { expect, test } from "vitest";
import {
	badlandsBand,
	badlandsShare,
	badlandsWeight,
	birchShare,
	birchWeight,
	bogShare,
	bogWeight,
	creekShare,
	creekWeight,
	darkShare,
	darkWeight,
	duneShare,
	duneWeight,
	floodShare,
	floodWeight,
	mesaShare,
	mesaWeight,
	oasisShare,
	oasisWeight,
	pineDensityOver,
	pineDensityUnder,
	pineSizeUnder,
	reedShare,
	reedWeight,
	screeShare,
	screeWeight,
	snowLine,
	snowShare,
	snowWeight,
} from "./sub-biome";

test("the snow grows with height, from none well under the line to full well over it", () => {
	let last = 0;
	for (let height = snowLine - 200; height <= snowLine + 200; height += 20) {
		const share = snowShare(7, 3000, 12000, height);
		expect(share).toBeGreaterThanOrEqual(last);
		last = share;
	}
	expect(snowShare(7, 3000, 12000, snowLine - 200)).toBe(0);
	expect(snowShare(7, 3000, 12000, snowLine + 200)).toBe(1);
});

test("a crest holds snow lower than even ground at the same height", () => {
	const height = snowLine - 40;
	expect(snowShare(7, 3000, 12000, height, 8)).toBeGreaterThan(
		snowShare(7, 3000, 12000, height, 0),
	);
});

test("the snow is a weight inside Lanternfell: none where the biome has none, and it fades with the biome", () => {
	const high = snowLine + 300;
	expect(snowWeight(7, 3000, 12000, 0, high)).toBe(0);
	expect(snowWeight(7, 3000, 12000, 0.5, high)).toBe(0.5);
	expect(snowWeight(7, 3000, 12000, 1, high)).toBe(1);
});

test("the same point gives the same snow, and the seed moves the line", () => {
	const height = snowLine;
	expect(snowShare(7, 3100, 12400, height)).toBe(
		snowShare(7, 3100, 12400, height),
	);
	const shares = new Set(
		[1, 2, 3, 4, 5].map((seed) => snowShare(seed, 3100, 12400, height)),
	);
	expect(shares.size).toBeGreaterThan(1);
});

test("the pines thin and shrink under snow, and stay as they were without it", () => {
	expect(pineDensityUnder(0)).toBe(1);
	expect(pineSizeUnder(0)).toBe(1);
	expect(pineDensityUnder(1)).toBeLessThan(0.5);
	expect(pineSizeUnder(1)).toBeLessThan(0.7);
});

test("scree grows with the slope and gives way on a crest", () => {
	expect(screeShare(0.2)).toBe(0);
	expect(screeShare(0.9)).toBe(1);
	expect(screeShare(0.6)).toBeGreaterThan(screeShare(0.5));
	expect(screeShare(0.9, 6)).toBe(0);
});

test("scree is a weight inside Lanternfell and snow lies over it", () => {
	expect(screeWeight(0, 0.9)).toBe(0);
	expect(screeWeight(0.5, 0.9)).toBe(0.5);
	expect(screeWeight(1, 0.9, 0, 1)).toBe(0);
});

test("bog fills hollows on gentle ground and gives way to snow and scree", () => {
	expect(bogShare(0, 0)).toBe(0);
	expect(bogShare(0, -8)).toBe(1);
	expect(bogShare(0.3, -8)).toBe(0);
	expect(bogWeight(0, 0, -8)).toBe(0);
	expect(bogWeight(1, 0, -8, 1)).toBe(0);
});

test("badlands lie on soft slopes and stripe with height", () => {
	expect(badlandsShare(0)).toBe(0);
	expect(badlandsShare(0.25)).toBe(1);
	expect(badlandsShare(0.9)).toBe(0);
	expect(badlandsWeight(0, 0.25)).toBe(0);
	expect(badlandsBand(0.5)).toBe(0);
	expect(badlandsBand(2)).toBe(1);
});

test("mesa tops are flat, high ground inside the Ochre Steps", () => {
	expect(mesaShare(0, 3)).toBe(1);
	expect(mesaShare(0.3, 3)).toBe(0);
	expect(mesaShare(0, -3)).toBe(0);
	expect(mesaWeight(0, 0, 3)).toBe(0);
});

test("dunes lie on low land near the sea and are a weight inside Saltmeadow", () => {
	let best = 0;
	for (let i = 0; i < 200; i++)
		best = Math.max(best, duneShare(7, i * 11, i * 5, 5));
	expect(best).toBeGreaterThan(0.5);
	expect(duneShare(7, 100, 100, 0)).toBe(0);
	expect(duneShare(7, 100, 100, 40)).toBe(0);
	expect(duneWeight(0, 7, 100, 100, 5)).toBe(0);
});

test("the reed marsh is a band along a river inside Saltmeadow", () => {
	expect(reedShare(0)).toBe(0);
	expect(reedShare(15)).toBe(1);
	expect(reedShare(60)).toBe(0);
	expect(reedWeight(0, 15)).toBe(0);
});

test("flood meadows are low ground along a river inside Thistlewake", () => {
	expect(floodShare(0)).toBe(0);
	expect(floodShare(30)).toBe(1);
	expect(floodShare(30, 6)).toBe(0);
	expect(floodShare(200)).toBe(0);
	expect(floodWeight(0, 30)).toBe(0);
});

test("tidal creeks are thin lines on low flats inside Saltmeadow", () => {
	let lines = 0;
	let cells = 0;
	for (let i = 0; i < 400; i++) {
		cells++;
		if (creekShare(7, i * 7, i * 3, 2) > 0.5) lines++;
	}
	expect(lines).toBeGreaterThan(0);
	expect(lines).toBeLessThan(cells / 3);
	expect(creekShare(7, 100, 100, 30)).toBe(0);
	expect(creekWeight(0, 7, 100, 100, 2)).toBe(0);
});

test("birch copses are noise patches on higher ground inside Thistlewake", () => {
	let patches = 0;
	for (let i = 0; i < 400; i++)
		if (birchShare(7, i * 23, i * 31, 3) > 0.5) patches++;
	expect(patches).toBeGreaterThan(0);
	expect(patches).toBeLessThan(200);
	expect(birchShare(7, 100, 100, -5)).toBe(0);
	expect(birchWeight(0, 7, 100, 100, 3)).toBe(0);
});

test("the oasis is a band along a river bed on low ground inside the Ochre Steps", () => {
	expect(oasisShare(5)).toBe(1);
	expect(oasisShare(60)).toBe(0);
	expect(oasisShare(5, 6)).toBe(0);
	expect(oasisWeight(0, 5)).toBe(0);
});

test("dark pine hollows fill the valleys under the snow line and double the pines", () => {
	expect(darkShare(100)).toBe(1);
	expect(darkShare(400)).toBe(0);
	expect(darkWeight(0, 100)).toBe(0);
	expect(pineDensityOver(1)).toBe(2);
	expect(pineDensityOver(0)).toBe(1);
});
