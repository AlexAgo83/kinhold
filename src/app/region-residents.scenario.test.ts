import { expect, it } from "vitest";
import { inspectedResident, regionResidents } from "./region-residents";

it("keeps the card on the same resident through a day, and says when it dies", () => {
	let hours = 6.5;
	const camp = regionResidents({
		hours: () => hours,
		site: { x: 50, y: 50 },
		size: 3,
	});
	const doings = new Set<string>();
	for (; hours < 30; hours += 0.25) {
		const second = camp.frames()[1];
		if (second) {
			const card = inspectedResident(second);
			expect(card.index).toBe(1);
			doings.add(card.doing);
		}
	}
	expect(doings.size).toBeGreaterThan(2);
	const stored = JSON.parse(JSON.stringify(camp.snapshot()));
	stored.residents[1].profile.health.torso = 0;
	const later = regionResidents({
		hours: () => hours,
		site: { x: 50, y: 50 },
		saved: stored,
	});
	hours += 0.2;
	expect(inspectedResident(later.frames()[1] as never).doing).toBe("dead");
});
