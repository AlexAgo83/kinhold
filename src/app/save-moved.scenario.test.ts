import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { upgradeSave } from "./ford-save";
import { moveSession } from "./save-moved";

// A game saved on the baked start square (version 10): a company of three on day 3, a lit campfire beside
// it, and a camp of three residents with their stock (save-v10.fixture.json).
const stored: unknown = JSON.parse(
	readFileSync(new URL("./save-v10.fixture.json", import.meta.url), "utf8"),
);

test("an old save from the baked square loads on the generated start with its camp round the company, its things and its needs kept", () => {
	const save = upgradeSave(stored);
	if (!save?.session)
		throw new Error("The fixture should load with its session.");
	expect(save.version).toBe(11);
	expect(save.moved).toBe(true);
	const leader = save.company[save.selected]?.position;
	if (!leader) throw new Error("The fixture should have a leader.");
	// Where the scene put the company: any arrival on the generated start.
	const arrival = { x: 980.4, y: 1101.7 };
	const session = moveSession(save.session, leader, arrival);
	const residents = save.session.residents ?? [];
	const movedResidents = session?.residents ?? [];
	expect(residents.length).toBe(3);
	expect(movedResidents.length).toBe(3);
	// The fire and every resident's places keep the same offset from the leader.
	const offset = (
		point: { x: number; y: number },
		from: { x: number; y: number },
	) => [point.x - from.x, point.y - from.y];
	const fire = save.session.camp?.fire;
	const movedFire = session?.camp?.fire;
	if (!fire || !movedFire) throw new Error("The fixture should have a fire.");
	expect(offset(movedFire, arrival)[0]).toBeCloseTo(
		offset(fire, leader)[0] as number,
		9,
	);
	expect(offset(movedFire, arrival)[1]).toBeCloseTo(
		offset(fire, leader)[1] as number,
		9,
	);
	residents.forEach((resident, index) => {
		const moved = movedResidents[index];
		if (!moved) throw new Error("A resident went missing.");
		for (const key of ["fireAt", "standAt", "bedAt", "woodAt"] as const) {
			expect(offset(moved[key], arrival)[0]).toBeCloseTo(
				offset(resident[key], leader)[0] as number,
				9,
			);
			expect(offset(moved[key], arrival)[1]).toBeCloseTo(
				offset(resident[key], leader)[1] as number,
				9,
			);
		}
		// What it carries and needs stays as it was.
		expect(moved.pack).toEqual(resident.pack);
		expect(moved.profile).toEqual(resident.profile);
		expect(moved.warmth).toBe(resident.warmth);
	});
	// The company keeps its sheets: inventory and body, item places in the pack grid untouched.
	expect(save.company.map((member) => member.sheet)).toEqual(
		(stored as { company: { sheet?: unknown }[] }).company.map(
			(member) => member.sheet,
		),
	);
	expect(session?.residentCamp).toEqual(save.session.residentCamp);
});
