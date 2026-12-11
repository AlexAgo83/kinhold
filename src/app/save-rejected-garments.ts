/**
 * The five generated garments taken out of the game on 2026-12-11 (M-2022): the operator rejected their
 * models. A save from before keeps loading: version 10 drops these items from every inventory they lie in
 * (a member's pack and worn slots, a loot container) and these garments from every figure's worn list. Worn
 * gear and weight are read from the inventory itself, so nothing else refers to them.
 */
export const rejectedItems: ReadonlySet<string> = new Set([
	"hempBreeches",
	"hempShirt",
	"longTrousers",
	"leatherMail",
	"lacedBoots",
]);

export const rejectedGarments: ReadonlySet<string> = new Set([
	"trousers-breeches",
	"tunic-shirt",
	"trousers-long",
	"tunic-mail",
	"boots-laced",
]);

const rejected = (item: unknown) =>
	typeof item === "object" &&
	item !== null &&
	rejectedItems.has(String((item as { kind?: unknown }).kind));

/** A copy of a stored save with every rejected item and garment taken out, wherever it lies in the save. */
export function withoutRejectedGarments<T>(value: T): T {
	if (Array.isArray(value))
		return value.map((child) => withoutRejectedGarments(child)) as T;
	if (typeof value !== "object" || value === null) return value;
	const copy: Record<string, unknown> = {};
	for (const [key, child] of Object.entries(value)) {
		if (key === "items" && Array.isArray(child))
			copy[key] = child
				.filter((item) => !rejected(item))
				.map((item) => withoutRejectedGarments(item));
		else if (key === "worn" && Array.isArray(child))
			copy[key] = child.filter((garment) => !rejectedGarments.has(garment));
		else copy[key] = withoutRejectedGarments(child);
	}
	return copy as T;
}
