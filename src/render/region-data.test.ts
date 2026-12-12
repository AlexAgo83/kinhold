import { expect, test } from "vitest";
import { loadRegion } from "./region-terrain";

test("the start square is 36 tiles of 512 cells round the start", async () => {
	const region = await loadRegion();
	expect(region.cells).toBe(512);
	expect(region.cell).toBe(2);
	expect(region.tileSize).toBe(1024);
	expect(region.start).toEqual({ x: 1030, y: 1030 });
	expect(region.tiles).toHaveLength(36);
	expect(region.regionMin).toBe(-2048);
	expect(region.regionMax).toBe(4096);
});
