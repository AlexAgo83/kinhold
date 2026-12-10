import { fieldItems } from "../../content/field-inventory";
import { bodyAt, type OnScreen } from "../render/body-shapes";
import type { CombatCue } from "../render/combat-poses";
import { pawnPickRadius } from "../render/field-picking";
import { wholeness } from "../sim/combat";
import {
	carriedGrams,
	encumbrance,
	itemDefinition,
	itemSize,
	looseEquipment,
	moveItem,
	transferItem,
} from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import type { Translator } from "../ui/catalogs/format-message";
import type { lootHud } from "../ui/loot-hud";
import type { JournalEntry } from "../ui/region-hud-panels";
import type { regionCompany } from "./region-company";

/** Two members trade when they stand within this many metres of each other. */
const tradeReach = 2;
/** A member who walks over to trade stops this far from the other, in metres. */
const tradeStop = 1.2;
/** Milliseconds a member spends binding a wound before the bandage takes. */
const treatTime = 4000;

const size = (item: { kind: string }, rotated?: boolean) =>
	itemSize(itemDefinition(fieldItems, item.kind), rotated);

type Deps = {
	company: ReturnType<typeof regionCompany>;
	/** Roster index of the member who trades: the one the player controls. */
	leader: () => number;
	view: () => {
		markers(): (MapPoint & { visible: boolean; body: OnScreen })[];
		placements(): { position: MapPoint }[];
		/** Plays a pose on a member for a while; none clears it. */
		cue?(index: number, pose?: CombatCue, ms?: number): void;
	};
	hud: () => ReturnType<typeof lootHud>;
	translator: () => Translator;
	walk(point: MapPoint): void;
	/** Milliseconds on the region clock. */
	clock: () => number;
	/** Whether a member is on the ground, knocked down by the fight. */
	down: (index: number) => boolean;
	/** Gets a knocked-down member up again, if the wounds allow it. */
	revive: (index: number) => void;
	journal: (message: JournalEntry["message"], point: MapPoint) => void;
};

/** Trading between two members: the two bags side by side in the loot panel, with the weights alive. */
export function regionTrade({
	company,
	leader,
	view,
	hud,
	translator,
	walk,
	clock,
	down,
	revive,
	journal,
}: Deps) {
	let pending: number | undefined;
	let open: number | undefined;
	/** A treatment under way: who binds whom, when it takes, and the healer's wholeness to spot a blow. */
	let treating:
		| { healer: number; patient: number; ends: number; whole: number }
		| undefined;
	let toTreat: number | undefined;
	/** What a body on the ground was wearing when its bag opened, to dress it again if it gets up. */
	const stripped = new Map<number, { id: string; slot: string }[]>();
	const bandage = (index: number) =>
		company[index]?.fieldCharacter.pack.items.find(
			({ kind }) => kind === "bandages",
		);
	const whole = (index: number) =>
		company[index]
			? wholeness(company[index].fieldCharacter.save().profile)
			: 0;
	const at = (index: number) =>
		view().placements()[index]?.position ?? { x: 0, y: 0 };
	function stopTreating(broken: boolean) {
		const was = treating;
		treating = undefined;
		if (was) view().cue?.(was.healer);
		toTreat = undefined;
		if (broken && was)
			journal(
				(msg) =>
					msg("hudEventTreatBroken", {
						name: company[was.healer]?.name(msg) ?? "",
					}),
				at(was.healer),
			);
	}
	function treat(index: number) {
		const healer = leader();
		if (!bandage(healer)) {
			journal((msg) => msg("hudEventNoBandages"), at(healer));
			return;
		}
		if (apart(index) > tradeReach) {
			toTreat = index;
			return walkTo(index);
		}
		toTreat = undefined;
		company[healer]?.orders.wait();
		view().cue?.(healer, "kneel", treatTime);
		treating = {
			healer,
			patient: index,
			ends: clock() + treatTime,
			whole: whole(healer),
		};
	}
	function bind({ healer, patient }: NonNullable<typeof treating>) {
		const item = bandage(healer);
		const mine = company[healer];
		const theirs = company[patient];
		if (!item || !mine || !theirs) return;
		const treated = mine.fieldCharacter.treat(
			item.id,
			at(healer),
			theirs.fieldCharacter.save().profile,
		);
		if (!treated) return;
		journal(
			(msg) =>
				msg("hudEventTreated", {
					healer: mine.name(msg),
					patient: theirs.name(msg),
				}),
			at(patient),
		);
		revive(patient);
	}
	const apart = (index: number) => {
		const places = view().placements();
		const here = places[leader()]?.position;
		const there = places[index]?.position;
		return here && there
			? Math.hypot(here.x - there.x, here.y - there.y)
			: Number.POSITIVE_INFINITY;
	};

	function show(index: number) {
		const mine = company[leader()];
		const theirs = company[index];
		if (!mine || !theirs) return;
		open = index;
		const { formatMessage: msg, locale } = translator();
		const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
		const load = (member: typeof mine) => () =>
			msg("lootLoad", {
				weight: number.format(
					carriedGrams(member.fieldCharacter.pack, fieldItems) / 1000,
				),
				limit: number.format(member.fieldCharacter.packLimit() / 1000),
			});
		const fill =
			(member: typeof mine) =>
			(): { ratio: number; tier: ReturnType<typeof encumbrance> } => {
				const weight = carriedGrams(member.fieldCharacter.pack, fieldItems);
				const limit = member.fieldCharacter.packLimit();
				return { ratio: weight / limit, tier: encumbrance(weight, limit) };
			};
		const mineBag = mine.fieldCharacter.pack;
		const theirBag = theirs.fieldCharacter.pack;
		// A body on the ground gives up what it wears too: the worn items join the grid where they can be taken.
		if ((down(index) || theirs.orders.down) && !stripped.has(index))
			stripped.set(index, looseEquipment(theirBag, fieldItems));
		hud().panel.show({
			title: msg("tradeTitle"),
			owner: theirs.name(msg),
			mine: mine.name(msg),
			hint: msg("tradeHint"),
			reach: msg("tradeReach"),
			box: { ...theirBag, size, load: load(theirs), fill: fill(theirs) },
			pack: { ...mineBag, size, load: load(mine), fill: fill(mine) },
			place(id, to, at) {
				const source = theirBag.items.some((item) => item.id === id)
					? theirBag
					: mineBag;
				const target = to === "pack" ? mineBag : theirBag;
				return source === target
					? Boolean(at) && moveItem(target, fieldItems, id, at ?? "pack")
					: transferItem(source, target, fieldItems, id, at);
			},
		});
	}

	/** Walks the leader to just short of another member. */
	function walkTo(index: number) {
		const places = view().placements();
		const here = places[leader()]?.position;
		const there = places[index]?.position;
		if (!here || !there) return;
		const away = Math.hypot(here.x - there.x, here.y - there.y) || 1;
		walk({
			x: there.x + ((here.x - there.x) / away) * tradeStop,
			y: there.y + ((here.y - there.y) / away) * tradeStop,
		});
	}

	/** Opens the trade now, or walks to the other member first. */
	function start(index: number) {
		if (apart(index) <= tradeReach) return show(index);
		pending = index;
		walkTo(index);
	}

	return {
		start,
		/** A right click's action on another member: tend a wounded one lying down, else trade or search the body. */
		act(index: number) {
			const member = company[index];
			if (
				down(index) &&
				!member?.orders.down &&
				member?.fieldCharacter.save().profile.wounds.length
			)
				return treat(index);
			start(index);
		},
		menu(index: number, point: MapPoint) {
			const { formatMessage: msg } = translator();
			const lying = down(index) || Boolean(company[index]?.orders.down);
			const wounded =
				company[index]?.fieldCharacter.save().profile.wounds.length;
			hud().showMenu(
				company[index]?.name(msg) ?? "",
				[
					[msg(lying ? "hudSearchBody" : "hudTrade"), () => start(index)],
					...(wounded && !company[index]?.orders.down
						? ([[msg("hudTreat"), () => treat(index)]] as const)
						: []),
				],
				point,
			);
		},
		/** Called every frame: opens a trade whose walk is over, and closes one the members walked away from. */
		frame() {
			// A body that got up dresses again in what it wore and still has: what was taken stays taken.
			for (const [index, items] of stripped) {
				const member = company[index];
				if (!member || down(index) || member.orders.down) continue;
				stripped.delete(index);
				for (const { id, slot } of items)
					moveItem(
						member.fieldCharacter.pack,
						fieldItems,
						id,
						slot as Parameters<typeof moveItem>[3],
					);
			}
			if (toTreat !== undefined && apart(toTreat) <= tradeReach) treat(toTreat);
			if (treating) {
				const { healer, patient, ends, whole: before } = treating;
				// A blow, or walking off, breaks the treatment.
				if (whole(healer) < before || apart(patient) > tradeReach)
					stopTreating(true);
				else if (clock() >= ends) {
					const done = treating;
					stopTreating(false);
					bind(done);
				}
			}
			if (pending !== undefined && apart(pending) <= tradeReach) {
				const index = pending;
				pending = undefined;
				show(index);
			}
			if (open !== undefined && hud().panel.open && apart(open) > tradeReach)
				hud().panel.close();
			if (!hud().panel.open) open = undefined;
		},
		cancel() {
			pending = undefined;
			toTreat = undefined;
		},
	};
}
