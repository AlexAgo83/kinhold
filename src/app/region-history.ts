import type { LootPiece } from "../../content/region-loot";
import type { Ruin } from "../sim/history/camp";
import {
	emptyDelta,
	type HistoryDelta,
	isGone,
	kill,
	readDelta,
	recruit,
	see,
} from "../sim/history/delta";
import {
	materialising,
	type PersonRecord,
	pointOf,
	type Settlement,
} from "../sim/history/live";
import { dutyOf, materialise } from "../sim/history/materialise";
import { roleNames } from "../sim/history/people";
import { campName } from "../sim/history/place-names";
import {
	bedsOf,
	type Place,
	type PlaceRecord,
	placeId,
	placeOf,
	placeRadius,
	placesNear,
	ruinYears,
} from "../sim/history/places";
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
	/** The delta a save kept, as read from it (anything unreadable is an empty delta). */
	saved?: unknown;
	/** Starts the history; a test passes the settlements straight in with `settle`. */
	run?: boolean;
	/** A history resident died: its body index, where it fell and what it leaves, for the region loot to lay. */
	fell?: (index: number, at: MapPoint, items: LootPiece[]) => void;
}) {
	let settlements: Settlement[] = [];
	let ruins: Ruin[] = [];
	let finalStep = 0;
	const layouts = new Map<string, Place>();
	// Every place the history knows, built once when the history arrives.
	let records: PlaceRecord[] | undefined;
	// The delta of this world: what the player changed. One saved under another history version is kept as it was and not applied.
	const stored = readDelta(deps.saved);
	let delta: HistoryDelta = stored.applies ? stored.delta : emptyDelta();
	const foreign = stored.applies ? undefined : stored.delta;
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
						ruins = done.ruins;
						finalStep = done.finalStep;
						records = undefined;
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
		// A settlement with huts: each person sleeps on the floor of one, not in the open by the fire.
		const settlement = settlements.find((one) => one.camp === camp);
		const beds = settlement
			? bedsOf(
					placeOf({
						kind: "settlement",
						camp,
						cell: settlement.cell,
						tier: settlement.tier,
					}),
					people.length,
				)
			: [];
		made.residents.forEach((body, i) => {
			const bed = beds[i];
			if (bed) {
				body.bedAt = bed;
				body.roofed = true;
			}
			const person = people[i] as PersonRecord;
			const { profile } = materialise(person, deps.worldSeed);
			profile.needs = body.profile.needs;
			body.profile = profile;
			body.index = firstIndex + camp * slots + i;
		});
		made.duties = people.map((person) =>
			dutyOf(roleNames[person.role] as string),
		);
		return {
			residents: regionResidents({
				hours: deps.hours,
				site: undefined,
				camp: made,
				world: deps.world,
				company: deps.player,
				// A history resident that dies is killed for good: its record is marked in the delta, whichever settlement it was.
				died: (at, items, index) => {
					deps.fell?.(index, at, items);
					const person = people[(index - firstIndex) % slots];
					if (person) delta = kill(delta, camp, person.id);
				},
			}),
			people,
		};
	}

	/** Brings the characters in line with where the player stands: new settlements materialise, left ones fall back. */
	function update() {
		const at = deps.player();
		if (!at || settlements.length === 0) return;
		for (const { camp, cell } of settlements) {
			const place = pointOf(cell);
			if (Math.hypot(place.x - at.x, place.y - at.y) <= placeRadius)
				delta = see(delta, camp);
		}
		const chosen = materialising(settlements, at, (camp, id) =>
			isGone(delta, camp, id),
		);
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
		settle(next: Settlement[], fallen: Ruin[] = [], last = 0) {
			settlements = next;
			ruins = fallen;
			finalStep = last;
			records = undefined;
		},
		/** The places within sight of the player: the buildings of settlements and the ruins of fallen camps. */
		places(): Place[] {
			const at = deps.player();
			if (!at) return [];
			records ??= [
				...settlements.map(
					({ camp, cell, tier }): PlaceRecord => ({
						kind: "settlement",
						camp,
						cell,
						tier,
					}),
				),
				...ruins.map(
					(ruin): PlaceRecord => ({
						kind: "ruin",
						camp: ruin.camp,
						cell: ruin.cell,
						years: ruinYears(ruin, finalStep),
						peak: ruin.peak,
					}),
				),
			];
			return placesNear(records, at).map((record) => {
				const id = placeId(record);
				let place = layouts.get(id);
				if (!place) {
					place = placeOf(record);
					layouts.set(id, place);
				}
				return place;
			});
		},
		step() {
			update();
			for (const { residents } of groups.values()) residents.step();
		},
		views(): ResidentView[] {
			return [...groups.values()].flatMap(({ residents }) => residents.views());
		},
		/** The settlements the history handed over, nearest to a point first: where a test or a map looks. */
		nearestTo(at: MapPoint): { camp: number; at: MapPoint } | undefined {
			let best: { camp: number; at: MapPoint } | undefined;
			let away = Number.POSITIVE_INFINITY;
			for (const { camp, cell } of settlements) {
				const place = pointOf(cell);
				const d = Math.hypot(place.x - at.x, place.y - at.y);
				if (d < away) {
					away = d;
					best = { camp, at: place };
				}
			}
			return best;
		},
		/** The settlement farthest from a point, for a test that must stand where the player seldom goes. */
		farthest(from: MapPoint): { camp: number; at: MapPoint } | undefined {
			let best: { camp: number; at: MapPoint } | undefined;
			let away = -1;
			for (const { camp, cell } of settlements) {
				const at = pointOf(cell);
				const d = Math.hypot(at.x - from.x, at.y - from.y);
				if (d > away) {
					away = d;
					best = { camp, at };
				}
			}
			return best;
		},
		/** The nearest place of a kind (a tier of settlement, or a ruin) to a point, for a test that must stand beside one. */
		nearestKind(
			kind: "camp" | "hamlet" | "village" | "ruin",
			from: MapPoint,
		): { camp: number; at: MapPoint } | undefined {
			let best: { camp: number; at: MapPoint } | undefined;
			let away = Number.POSITIVE_INFINITY;
			const consider = (camp: number, cell: number) => {
				const at = pointOf(cell);
				const d = Math.hypot(at.x - from.x, at.y - from.y);
				if (d < away) {
					away = d;
					best = { camp, at };
				}
			};
			if (kind === "ruin") for (const r of ruins) consider(r.camp, r.cell);
			else
				for (const s of settlements)
					if (s.tier === kind) consider(s.camp, s.cell);
			return best;
		},
		/** The named settlements the map shows: the ones the player has been near, or all of them when asked. */
		named(all: boolean): { name: string; x: number; y: number }[] {
			return settlements
				.filter(({ camp }) => all || delta.seen.includes(camp))
				.map(({ camp, cell }) => {
					const at = pointOf(cell);
					return {
						name: campName(deps.worldSeed, camp),
						x: at.x,
						y: at.y,
					};
				});
		},
		/**
		 * A person of a settlement joins the company: it leaves its camp for good (the delta keeps it) and comes back as
		 * the character the record made, standing where it stood. Undefined when no such person stands here.
		 */
		recruit(index: number) {
			const camp = Math.floor((index - firstIndex) / slots);
			const group = groups.get(camp);
			const person = group?.people[(index - firstIndex) % slots];
			const view = group?.residents.views().find((one) => one.index === index);
			if (!group || !person || !view) return undefined;
			const { profile, gear } = materialise(person, deps.worldSeed);
			delta = recruit(delta, camp, person.id);
			groups.delete(camp);
			update();
			return {
				x: view.x,
				y: view.y,
				heading: view.heading,
				seed: (person.id + 1) * 7919 + camp,
				profile,
				gear,
			};
		},
		/** The camps whose people are characters now, for what draws their places. */
		materialised: () => [...groups.keys()],
		/** What the save keeps: a delta from another history version as it was, else the kills of this play, or nothing. */
		snapshot: (): HistoryDelta | undefined =>
			foreign ??
			(delta.killed.length > 0 ||
			delta.recruited.length > 0 ||
			delta.joined >= 0 ||
			delta.seen.length > 0
				? delta
				: undefined),
		stop: () => stop?.(),
	};
}
