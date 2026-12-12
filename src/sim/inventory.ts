// In character sheet order: the first six down the left of the figure, the rest down the right.
// In body order: the sheet shows the first six down the left of the figure, the rest down the right.
export const slots = [
	"head",
	"back",
	"under",
	"torso",
	"belt",
	"legs",
	"hands",
	"rightHand",
	"leftHand",
	"tool",
	"pack",
	"feet",
] as const;
type EquipmentSlot = (typeof slots)[number];
export type SupplyUse = "eat" | "treat";
export type ItemDefinition = {
	width: number;
	height: number;
	grams: number;
	slots?: readonly EquipmentSlot[];
	use?: SupplyUse;
	/** Hunger an "eat" item restores; rations restore the default. */
	food?: number;
	/** Hours of healing a "treat" item gives; bandages give the default, a day. */
	heal?: number;
	/** The kind the item becomes once cooked, for raw food. */
	cooksInto?: string;
	/** What `count` of these make together at work: one item of `kind`. */
	makes?: { kind: string; count: number };
};
export type ItemDefinitions = Record<string, ItemDefinition>;
export type GridPosition = { x: number; y: number; rotated?: boolean };
export type ItemLocation = GridPosition | EquipmentSlot;
export type Inventory = {
	width: number;
	height: number;
	items: {
		id: string;
		kind: string;
		at: ItemLocation;
		/** The Cooking level of whoever cooked it, so eating it feeds more; absent on raw food and old saves. */
		cookedAt?: number;
	}[];
};

export function itemDefinition(
	definitions: ItemDefinitions,
	kind: string,
): ItemDefinition {
	const definition = definitions[kind];
	if (!definition) throw new RangeError(`Unknown inventory item: ${kind}`);
	return definition;
}

export function itemSize(item: ItemDefinition, rotated = false) {
	return rotated
		? { width: item.height, height: item.width }
		: { width: item.width, height: item.height };
}

export function canMove(
	inventory: Inventory,
	definitions: ItemDefinitions,
	id: string,
	to: ItemLocation,
) {
	const item = inventory.items.find((entry) => entry.id === id);
	if (!item) return false;
	const definition = itemDefinition(definitions, item.kind);
	if (typeof to === "string")
		return (
			Boolean(definition.slots?.includes(to)) &&
			!inventory.items.some((entry) => entry.id !== id && entry.at === to)
		);

	const size = itemSize(definition, to.rotated);
	if (
		!Number.isInteger(to.x) ||
		!Number.isInteger(to.y) ||
		to.x < 0 ||
		to.y < 0 ||
		to.x + size.width > inventory.width ||
		to.y + size.height > inventory.height
	)
		return false;

	return !inventory.items.some((entry) => {
		const other = entry.at;
		if (entry.id === id || typeof other === "string") return false;
		const occupied = itemSize(
			itemDefinition(definitions, entry.kind),
			other.rotated,
		);
		return (
			to.x < other.x + occupied.width &&
			other.x < to.x + size.width &&
			to.y < other.y + occupied.height &&
			other.y < to.y + size.height
		);
	});
}

export function moveItem(
	inventory: Inventory,
	definitions: ItemDefinitions,
	id: string,
	to: ItemLocation,
) {
	const item = inventory.items.find((entry) => entry.id === id);
	if (!item || !canMove(inventory, definitions, id, to)) return false;
	item.at = typeof to === "string" ? to : { ...to };
	return true;
}

/** First free cell for an item kind, upright before rotated, row by row. */
export function firstFit(
	inventory: Inventory,
	definitions: ItemDefinitions,
	kind: string,
): GridPosition | undefined {
	const probe = { id: "\0probe", kind, at: { x: 0, y: 0 } };
	const trial = { ...inventory, items: [...inventory.items, probe] };
	for (const rotated of [false, true])
		for (let y = 0; y < inventory.height; y++)
			for (let x = 0; x < inventory.width; x++) {
				const at = rotated ? { x, y, rotated } : { x, y };
				if (canMove(trial, definitions, probe.id, at)) return at;
			}
	return undefined;
}

/**
 * Repacks the grid, the largest items first and each in the first free cell; worn items stay put.
 * Nothing moves when the repacked items would not all fit.
 */
export function sortItems(inventory: Inventory, definitions: ItemDefinitions) {
	const loose = inventory.items.filter(({ at }) => typeof at !== "string");
	const area = ({ kind }: { kind: string }) => {
		const { width, height } = itemDefinition(definitions, kind);
		return width * height;
	};
	loose.sort(
		(a, b) =>
			area(b) - area(a) ||
			a.kind.localeCompare(b.kind) ||
			a.id.localeCompare(b.id),
	);
	const packed: Inventory = {
		...inventory,
		items: inventory.items.filter(({ at }) => typeof at === "string"),
	};
	const places = new Map<string, GridPosition>();
	for (const item of loose) {
		const at = firstFit(packed, definitions, item.kind);
		if (!at) return false;
		places.set(item.id, at);
		packed.items.push({ ...item, at });
	}
	for (const item of loose) item.at = places.get(item.id) ?? item.at;
	return true;
}

/** Moves an item to another inventory, at a cell or the first free one. */
export function transferItem(
	from: Inventory,
	to: Inventory,
	definitions: ItemDefinitions,
	id: string,
	at?: ItemLocation,
) {
	const index = from.items.findIndex((entry) => entry.id === id);
	const item = from.items[index];
	if (!item) return false;
	const trial = {
		...to,
		items: [...to.items, { ...item, at: { x: 0, y: 0 } }],
	};
	const target = at
		? canMove(trial, definitions, id, at)
			? at
			: undefined
		: firstFit(to, definitions, item.kind);
	if (!target) return false;
	from.items.splice(index, 1);
	to.items.push({
		...item,
		at: typeof target === "string" ? target : { ...target },
	});
	return true;
}

export function rotateItem(position: GridPosition): GridPosition {
	return { ...position, rotated: !position.rotated };
}

export function carriedGrams(
	inventory: Inventory,
	definitions: ItemDefinitions,
) {
	return inventory.items.reduce(
		(weight, item) => weight + itemDefinition(definitions, item.kind).grams,
		0,
	);
}

export function carryLimit(strength: number) {
	return 20_000 + strength * 1000;
}

export function encumbrance(weight: number, limit: number) {
	return weight > limit
		? "overloaded"
		: weight >= limit * 0.8
			? "burdened"
			: "normal";
}

/**
 * Takes every equipped item off into the grid, each into the first free cell, growing the grid by a row when
 * none is free; returns what it moved, with the slot each came from, so it can be put back.
 */
export function looseEquipment(
	inventory: Inventory,
	definitions: ItemDefinitions,
) {
	const moved: { id: string; slot: EquipmentSlot }[] = [];
	for (const item of inventory.items) {
		if (typeof item.at !== "string") continue;
		const slot = item.at;
		item.at = { x: 0, y: inventory.height };
		let at = firstFit(inventory, definitions, item.kind);
		while (!at) {
			inventory.height++;
			at = firstFit(inventory, definitions, item.kind);
		}
		item.at = at;
		moved.push({ id: item.id, slot });
	}
	return moved;
}
