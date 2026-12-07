import { fieldItems } from "../../content/field-inventory";
import { bodyAt, type OnScreen } from "../render/body-shapes";
import { pawnPickRadius } from "../render/field-picking";
import {
	carriedGrams,
	encumbrance,
	itemDefinition,
	itemSize,
	moveItem,
	transferItem,
} from "../sim/inventory";
import type { MapPoint } from "../sim/point";
import type { Translator } from "../ui/catalogs/format-message";
import type { lootHud } from "../ui/loot-hud";
import type { regionCompany } from "./region-company";

/** Two members trade when they stand within this many metres of each other. */
const tradeReach = 2;
/** A member who walks over to trade stops this far from the other, in metres. */
const tradeStop = 1.2;

const size = (item: { kind: string }, rotated?: boolean) =>
	itemSize(itemDefinition(fieldItems, item.kind), rotated);

type Deps = {
	company: ReturnType<typeof regionCompany>;
	/** Roster index of the member who trades: the one the player controls. */
	leader: () => number;
	view: () => {
		markers(): (MapPoint & { visible: boolean; body: OnScreen })[];
		placements(): { position: MapPoint }[];
	};
	hud: () => ReturnType<typeof lootHud>;
	translator: () => Translator;
	walk(point: MapPoint): void;
};

/** Trading between two members: the two bags side by side in the loot panel, with the weights alive. */
export function regionTrade({
	company,
	leader,
	view,
	hud,
	translator,
	walk,
}: Deps) {
	let pending: number | undefined;
	let open: number | undefined;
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

	/** Opens the trade now, or walks to the other member first. */
	function start(index: number) {
		if (apart(index) <= tradeReach) return show(index);
		pending = index;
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

	return {
		/** The roster index of the other member standing under a screen point, or -1. */
		at(point: MapPoint) {
			return bodyAt(
				point,
				view()
					.markers()
					.map(({ body }, index) =>
						index === leader() || company[index]?.orders.down
							? undefined
							: body,
					),
				pawnPickRadius,
			);
		},
		start,
		menu(index: number, point: MapPoint) {
			const { formatMessage: msg } = translator();
			hud().showMenu(
				company[index]?.name(msg) ?? "",
				[[msg("hudTrade"), () => start(index)]],
				point,
			);
		},
		/** Called every frame: opens a trade whose walk is over, and closes one the members walked away from. */
		frame() {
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
		},
	};
}
