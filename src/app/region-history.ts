import {
	materialising,
	type PersonRecord,
	pointOf,
	type Settlement,
} from "../sim/history/live";
import { materialise } from "../sim/history/materialise";
import { worldYears } from "../sim/history/world";
import type { MapPoint } from "../sim/point";
import type { ResidentView, ResidentWorld } from "../sim/resident";
import { createCamp } from "../sim/resident-camp";
import { startHistory } from "./history-run";
import { regionResidents } from "./region-residents";

/**
 * The history in the live region scene (docs/design/world-history.md, slice 6): the world seed's history is lived in a
 * worker at game load, and the people of the settlements near the player become characters, built from their records
 * by `materialise` and kept by the resident machinery like the company's own camp. When the player moves away they
 * fall back to records: nothing but the delta (a person killed, a camp joined) is kept.
 */

/** Residents of the history carry indexes from here up, so they never meet the company camp's own (0 to 4). */
const firstIndex = 1000;
const slots = 8;

export function regionHistory(deps: {
	worldSeed: number;
	hours: () => number;
	player: () => MapPoint | undefined;
	world?: ResidentWorld;
	/** People the save's delta marks as killed: they never materialise again. */
	killed?: (camp: number, id: number) => boolean;
	/** Starts the history; a test passes the settlements straight in with `settle`. */
	run?: boolean;
}) {
	let settlements: Settlement[] = [];
	const groups = new Map<
		number,
		{ residents: ReturnType<typeof regionResidents>; people: PersonRecord[] }
	>();
	const stop =
		deps.run === false
			? undefined
			: startHistory(
					deps.worldSeed,
					worldYears,
					() => {},
					(done) => {
						settlements = done.handover;
					},
				);

	/** Builds the camp of a settlement's chosen people as residents, each with the profile its record implies. */
	function build(camp: number, people: PersonRecord[]) {
		const first = people[0] as PersonRecord;
		const at = pointOf(first.cell);
		const made = createCamp(
			deps.worldSeed * 31 + camp,
			at,
			deps.hours(),
			people.length,
		);
		made.residents.forEach((body, i) => {
			const person = people[i] as PersonRecord;
			const { profile } = materialise(person, deps.worldSeed);
			profile.needs = body.profile.needs;
			body.profile = profile;
			body.index = firstIndex + camp * slots + i;
		});
		return {
			residents: regionResidents({
				hours: deps.hours,
				site: undefined,
				camp: made,
				world: deps.world,
				company: deps.player,
			}),
			people,
		};
	}

	/** Brings the characters in line with where the player stands: new settlements materialise, left ones fall back. */
	function update() {
		const at = deps.player();
		if (!at || settlements.length === 0) return;
		const chosen = materialising(settlements, at, deps.killed);
		const byCamp = new Map<number, PersonRecord[]>();
		for (const person of chosen)
			byCamp.set(person.camp, [...(byCamp.get(person.camp) ?? []), person]);
		for (const camp of [...groups.keys()])
			if (!byCamp.has(camp)) groups.delete(camp);
		for (const [camp, people] of byCamp)
			if (!groups.has(camp)) groups.set(camp, build(camp, people));
	}

	return {
		/** Gives the settlements without running the history (tests, and a load that has them already). */
		settle(next: Settlement[]) {
			settlements = next;
		},
		step() {
			update();
			for (const { residents } of groups.values()) residents.step();
		},
		views(): ResidentView[] {
			return [...groups.values()].flatMap(({ residents }) => residents.views());
		},
		/** The camps whose people are characters now, for what draws their places. */
		materialised: () => [...groups.keys()],
		stop: () => stop?.(),
	};
}
