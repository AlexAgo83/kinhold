import { expect, test } from "vitest";
import { floraPending } from "./flora-pending";

const settled = {
	preparing: false,
	enabled: true,
	planned: 4,
	revision: 4,
	queued: 0,
};

test("plants are settled when nothing loads, is stale or is queued", () => {
	expect(floraPending(settled)).toBe(false);
});

test("plants are pending while the models load", () => {
	expect(floraPending({ ...settled, preparing: true })).toBe(true);
});

test("plants are pending until a plan covers the current ground", () => {
	expect(floraPending({ ...settled, planned: undefined })).toBe(true);
	expect(floraPending({ ...settled, revision: 5 })).toBe(true);
});

test("plants are pending while batches wait to be built", () => {
	expect(floraPending({ ...settled, queued: 3 })).toBe(true);
});

test("switched-off vegetation is never pending", () => {
	expect(
		floraPending({ ...settled, enabled: false, preparing: true, queued: 2 }),
	).toBe(false);
});
