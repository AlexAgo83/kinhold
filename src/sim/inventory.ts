export const slots = [
	"head",
	"torso",
	"rightHand",
	"legs",
	"pack",
	"tool",
	"leftHand",
	"feet",
] as const;
type EquipmentSlot = (typeof slots)[number];
export type SupplyUse = "drink" | "eat" | "treat";
export type ItemDefinition = {
	width: number;
	height: number;
	grams: number;
	slots?: readonly EquipmentSlot[];
	use?: SupplyUse;
};
export type ItemDefinitions = Record<string, ItemDefinition>;
export type GridPosition = { x: number; y: number; rotated?: boolean };
export type ItemLocation = GridPosition | EquipmentSlot;
export type Inventory = {
	width: number;
	height: number;
	items: { id: string; kind: string; at: ItemLocation }[];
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
